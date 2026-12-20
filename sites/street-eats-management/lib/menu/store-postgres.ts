import "server-only";
import { query, transaction } from "../auth/store-postgres";
import { convert, type Ingredient } from "../sales/rules";
import type { Category, Choice, MenuProduct, MenuStore, OptionGroup, Table } from "./store";

const isDuplicate = (err: unknown) => (err as { code?: string }).code === "23505";
const branchName = `(select b.name from branches b where b.id = %s)`;

export const choiceIngredients = (column: string) =>
  `select g.option_id as "optionId", g.item_id as "itemId", i.name, g.quantity::float8 as quantity, g.unit,
     i.unit as "itemUnit", i.active as "itemActive", i.unit_cost::float8 as "unitCost"
   from option_ingredients g join stock_items i on i.id = g.item_id where g.option_id = any(${column}) order by lower(i.name)`;

export const postgresMenuStore: MenuStore = {
  async categories() {
    const r = await query<Category>(
      `select c.id, c.name, c.active, (select count(*) from products p where lower(p.category) = lower(c.name) and p.active)::int as products
       from menu_categories c order by c.active desc, c.created_at, c.name`,
    );
    return r.rows;
  },

  async saveCategory({ id, name }) {
    try {
      if (id) {
        // Items keep the category they are filed under, by name, so they follow a rename.
        return await transaction(async (q) => {
          const old = await q<{ name: string }>(`select name from menu_categories where id = $1 for update`, [id]);
          if (!old.rows[0]) return "missing";
          await q(`update menu_categories set name = $2 where id = $1`, [id, name]);
          await q(`update products set category = $2 where lower(category) = lower($1)`, [old.rows[0].name, name]);
          return "saved";
        });
      }
      await query(`insert into menu_categories (name) values ($1)`, [name]);
      return "saved";
    } catch (err) {
      if (isDuplicate(err)) return "duplicate";
      throw err;
    }
  },

  async setCategoryActive(id, active) {
    return !!(await query(`update menu_categories set active = $2 where id = $1 and active <> $2`, [id, active])).rowCount;
  },

  async groups(branches) {
    const found = await query<Omit<OptionGroup, "choices">>(
      `select g.id, g.branch, ${branchName.replace("%s", "g.branch")} as "branchName", g.name, g.purpose, g.multiple, g.required, g.active,
         (select count(*) from product_option_groups l join products p on p.id = l.product_id where l.group_id = g.id and p.active)::int as items
       from option_groups g where g.branch = any($1) order by g.active desc, g.purpose, lower(g.name)`,
      [branches],
    );
    const choices = await query<Omit<Choice, "ingredients"> & { groupId: string }>(
      `select o.group_id as "groupId", o.id, o.name, o.price::float8 as price from options o where o.group_id = any($1) order by o.sort`,
      [found.rows.map((g) => g.id)],
    );
    const parts = await query<Ingredient & { optionId: string }>(choiceIngredients("$1"), [choices.rows.map((c) => c.id)]);
    return found.rows.map((g): OptionGroup => ({
      ...g,
      choices: choices.rows.filter((c) => c.groupId === g.id).map((c) => ({ id: c.id, name: c.name, price: c.price, ingredients: parts.rows.filter((p) => p.optionId === c.id) })),
    }));
  },

  async saveGroup(group, branches, userId) {
    const { id, branch, name, purpose, multiple, required, choices } = group;
    if (!branches.includes(branch)) return "missing";
    try {
      return await transaction(async (q) => {
        // Every ingredient is a current item of this branch, in a unit that fits it.
        const itemIds = [...new Set(choices.flatMap((c) => c.ingredients.map((g) => g.itemId)))];
        const items = await q<{ id: string; unit: string }>(`select id, unit from stock_items where id = any($1) and branch = $2 and active order by id for update`, [itemIds, branch]);
        if (items.rows.length !== itemIds.length) return "missing";
        const unitOf = new Map(items.rows.map((i) => [i.id, i.unit]));
        if (choices.some((c) => c.ingredients.some((g) => convert(g.quantity, g.unit, unitOf.get(g.itemId)!) === null))) return "missing";

        const saved = id
          ? await q<{ id: string }>(`update option_groups set name = $3, purpose = $4, multiple = $5, required = $6 where id = $1 and branch = $2 and active returning id`, [id, branch, name, purpose, multiple, required])
          : await q<{ id: string }>(`insert into option_groups (branch, name, purpose, multiple, required, created_by) values ($1, $2, $3, $4, $5, $6) returning id`, [branch, name, purpose, multiple, required, userId]);
        const groupId = saved.rows[0]?.id;
        if (!groupId) return "missing";
        // Past orders keep their own copy of what was chosen, so the choices can be replaced.
        await q(`delete from options where group_id = $1`, [groupId]);
        for (const [sort, c] of choices.entries()) {
          const option = await q<{ id: string }>(`insert into options (group_id, name, price, sort) values ($1, $2, $3, $4) returning id`, [groupId, c.name, c.price, sort]);
          for (const g of c.ingredients) await q(`insert into option_ingredients (option_id, item_id, quantity, unit) values ($1, $2, $3, $4)`, [option.rows[0].id, g.itemId, g.quantity, g.unit]);
        }
        return "saved";
      });
    } catch (err) {
      if (isDuplicate(err)) return "duplicate";
      throw err;
    }
  },

  async setGroupActive(id, branches, active) {
    try {
      const r = await query(`update option_groups set active = $3 where id = $1 and branch = any($2) and active <> $3`, [id, branches, active]);
      return r.rowCount ? "saved" : "missing";
    } catch (err) {
      if (isDuplicate(err)) return "duplicate";
      throw err;
    }
  },

  async products(branches) {
    const r = await query<MenuProduct>(
      `select p.id, p.branch, ${branchName.replace("%s", "p.branch")} as "branchName", p.name, p.category, p.price::float8 as price, p.available,
         (select (extract(epoch from i.updated_at) * 1000)::float8 from product_images i where i.product_id = p.id) as "imageAt",
         coalesce((select array_agg(l.group_id order by l.sort) from product_option_groups l where l.product_id = p.id), '{}') as "groupIds"
       from products p where p.branch = any($1) and p.active order by p.category, lower(p.name), p.branch`,
      [branches],
    );
    return r.rows;
  },

  setProductMenu({ id, available, groupIds }, branches) {
    return transaction(async (q) => {
      const product = await q<{ branch: string }>(`update products set available = $3 where id = $1 and branch = any($2) and active returning branch`, [id, branches, available]);
      if (!product.rows[0]) return "missing";
      const fit = await q(`select 1 from option_groups where id = any($1) and branch = $2 and active`, [groupIds, product.rows[0].branch]);
      if (fit.rows.length !== groupIds.length) throw new Error("groups");
      await q(`delete from product_option_groups where product_id = $1`, [id]);
      for (const [sort, group] of groupIds.entries()) await q(`insert into product_option_groups (product_id, group_id, sort) values ($1, $2, $3)`, [id, group, sort]);
      return "saved";
    }).catch((err) => {
      if (err instanceof Error && err.message === "groups") return "missing";
      throw err;
    });
  },

  async savePicture(productId, branches, type, data) {
    const r = await query(
      `insert into product_images (product_id, content_type, data) select p.id, $3, $4 from products p where p.id = $1 and p.branch = any($2) and p.active
       on conflict (product_id) do update set content_type = excluded.content_type, data = excluded.data, updated_at = now()`,
      [productId, branches, type, data],
    );
    return !!r.rowCount;
  },

  async removePicture(productId, branches) {
    return !!(await query(`delete from product_images i using products p where i.product_id = $1 and p.id = i.product_id and p.branch = any($2)`, [productId, branches])).rowCount;
  },

  async picture(productId, branches) {
    const r = await query<{ type: string; data: Buffer; at: number }>(
      `select i.content_type as type, i.data, (extract(epoch from i.updated_at) * 1000)::float8 as at
       from product_images i join products p on p.id = i.product_id where i.product_id = $1 and p.branch = any($2)`,
      [productId, branches],
    );
    return r.rows[0] ?? null;
  },

  async tables(branches) {
    const r = await query<Table>(
      `select t.id, t.branch, ${branchName.replace("%s", "t.branch")} as "branchName", t.name, t.active from dining_tables t where t.branch = any($1) order by t.active desc, t.branch, length(t.name), lower(t.name)`,
      [branches],
    );
    return r.rows;
  },

  async saveTable({ id, branch, name }, branches) {
    if (!branches.includes(branch)) return "missing";
    try {
      const r = id
        ? await query(`update dining_tables set name = $3 where id = $1 and branch = $2`, [id, branch, name])
        : await query(`insert into dining_tables (branch, name) values ($1, $2)`, [branch, name]);
      return r.rowCount ? "saved" : "missing";
    } catch (err) {
      if (isDuplicate(err)) return "duplicate";
      throw err;
    }
  },

  async setTableActive(id, branches, active) {
    try {
      const r = await query(`update dining_tables set active = $3 where id = $1 and branch = any($2) and active <> $3`, [id, branches, active]);
      return r.rowCount ? "saved" : "missing";
    } catch (err) {
      if (isDuplicate(err)) return "duplicate";
      throw err;
    }
  },
};
