// Sample content copied from the mockup. Plans and chores are real: see lib/board.

type FamilyUser = { id: string; name: string; role: "head" | "adult" | "child" };

const colors = ["bg-sky", "bg-coral", "bg-sun", "bg-teal", "bg-grape", "bg-pink"];

/** Head of household first, then the other adults, then the children. */
export function toPeople(users: FamilyUser[]) {
  const order = { head: 0, adult: 1, child: 2 };
  return [...users]
    .sort((a, b) => order[a.role] - order[b.role])
    .map((u, i) => ({
      id: u.id,
      name: u.name,
      initial: (Array.from(u.name)[0] ?? "?").toUpperCase(),
      color: colors[i % colors.length],
      child: u.role === "child",
    }));
}

export type FamilyPerson = ReturnType<typeof toPeople>[number];

export const dinners = [
  { meal: "Homemade pizza", tint: "bg-sun" },
  { meal: "Chicken biryani", tint: "bg-sun-soft" },
  { meal: "Taco night", tint: "bg-coral-soft" },
  { meal: "Pasta bake", tint: "bg-sky-soft" },
  { meal: "Soup & grilled cheese", tint: "bg-teal-soft" },
  { meal: "Takeout pick", tint: "bg-grape-soft" },
  { meal: "Kids choose!", tint: "border-dashed text-muted" },
];

export const groceries = ["Milk", "Bananas", "Pizza dough", "Mozzarella", "Popcorn"];

export const events = [
  { month: "Dec", day: 18, title: "School winter concert", color: "bg-sun" },
  { month: "Dec", day: 24, title: "Family trip starts", color: "bg-coral" },
];
