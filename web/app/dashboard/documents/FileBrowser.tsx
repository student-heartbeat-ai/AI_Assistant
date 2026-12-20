"use client";

// Folder-tree browser for the connected Drive folder - breadcrumb
// navigation, upload (with a required category), new-folder creation, and
// per-file re-categorization. Any logged-in tenant user can browse/
// upload/create-folder once a connection + base folder exist (see
// /api/drive/files, /api/drive/upload, /api/drive/folders for the access
// rationale); managing the CATEGORY LIST itself is admin-only
// (CategoryManager).

import { useEffect, useRef, useState } from "react";
import type { DocumentCategory } from "@/lib/db";
import CategoryManager from "./CategoryManager";

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  isFolder: boolean;
  modifiedTime: string;
  size: string | null;
  iconLink: string;
  webViewLink: string;
  documentId: number | null;
  documentCategoryId: number | null;
  categoryName: string | null;
}

function formatBytes(size: string | null): string {
  if (!size) return "—";
  const bytes = Number(size);
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FileBrowser({
  baseFolderId,
  baseFolderName,
  isAdmin,
}: {
  baseFolderId: string;
  baseFolderName: string;
  isAdmin: boolean;
}) {
  const [path, setPath] = useState<{ id: string; name: string }[]>([{ id: baseFolderId, name: baseFolderName }]);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState<string | null>(null);
  const [pendingUpload, setPendingUpload] = useState<FileList | null>(null);
  const [uploadCategoryId, setUploadCategoryId] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentFolder = path[path.length - 1];

  async function loadFiles(folderId: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/drive/files?folderId=${encodeURIComponent(folderId)}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to load files");
      setFiles(body.files);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load files");
    } finally {
      setLoading(false);
    }
  }

  async function loadCategories() {
    try {
      const res = await fetch("/api/drive/categories");
      const body = await res.json();
      if (res.ok) setCategories(body.categories);
    } catch {
      // Category list failing to load isn't fatal - the file browser
      // itself still works, uploads just default to uncategorized.
    }
  }

  useEffect(() => {
    loadFiles(currentFolder.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentFolder.id]);

  useEffect(() => {
    loadCategories();
  }, []);

  function openFolder(folder: DriveFile) {
    setPath((prev) => [...prev, { id: folder.id, name: folder.name }]);
  }

  function jumpToBreadcrumb(index: number) {
    setPath((prev) => prev.slice(0, index + 1));
  }

  function handleFilesPicked(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    // A required category choice happens BEFORE the actual upload call -
    // see the design decision (fixed category per file). Held here rather
    // than uploaded immediately so the person picks a category once for
    // the whole batch instead of being asked per file.
    setPendingUpload(fileList);
    setUploadCategoryId("");
  }

  async function confirmUpload() {
    if (!pendingUpload) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of Array.from(pendingUpload)) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("folderId", currentFolder.id);
        if (uploadCategoryId) formData.append("documentCategoryId", uploadCategoryId);
        const res = await fetch("/api/drive/upload", { method: "POST", body: formData });
        if (!res.ok) {
          const body = await res.json();
          throw new Error(body.error || `Failed to upload ${file.name}`);
        }
      }
      await loadFiles(currentFolder.id);
      setPendingUpload(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleCreateFolder() {
    const name = newFolderName?.trim();
    if (!name) return;
    setCreatingFolder(true);
    setError(null);
    try {
      const res = await fetch("/api/drive/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId: currentFolder.id, name }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to create folder");
      setNewFolderName(null);
      await loadFiles(currentFolder.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create folder");
    } finally {
      setCreatingFolder(false);
    }
  }

  async function handleRecategorize(file: DriveFile, newCategoryId: string) {
    // A file with no documents row (uploaded directly in Drive, not
    // through this app) can't be re-categorized here - there's no
    // document_id to PATCH. The dropdown is disabled for that case (see
    // the render below), so this shouldn't normally be reachable without one.
    if (!file.documentId) return;

    const documentCategoryId = newCategoryId ? Number(newCategoryId) : null;
    const prevFiles = files;
    // Optimistic update - the PATCH below reverts it on failure.
    setFiles((prev) =>
      prev.map((f) =>
        f.documentId === file.documentId
          ? {
              ...f,
              documentCategoryId,
              categoryName: categories.find((c) => c.documentCategoryId === documentCategoryId)?.categoryName ?? null,
            }
          : f,
      ),
    );

    try {
      const res = await fetch(`/api/drive/documents/${file.documentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentCategoryId }),
      });
      if (!res.ok) throw new Error("Failed to update category");
    } catch (err) {
      setFiles(prevFiles);
      setError(err instanceof Error ? err.message : "Failed to update category");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap items-center gap-1 text-sm">
          {path.map((crumb, i) => (
            <span key={crumb.id} className="flex items-center gap-1">
              {i > 0 && <span className="text-ink-soft">/</span>}
              <button
                type="button"
                onClick={() => jumpToBreadcrumb(i)}
                className={i === path.length - 1 ? "font-semibold text-forest-deep" : "text-ink-soft hover:text-forest"}
              >
                {crumb.name}
              </button>
            </span>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && <CategoryManager categories={categories} onCategoriesChange={setCategories} />}
          <button
            type="button"
            onClick={() => setNewFolderName("")}
            className="rounded-lg border border-moss-line bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:bg-[#F5F3EC]"
          >
            New folder
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => handleFilesPicked(e.target.files)}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="rounded-lg bg-forest-deep px-3.5 py-2 text-xs font-semibold text-[#FBF8F0] disabled:opacity-60"
          >
            Upload
          </button>
        </div>
      </div>

      {newFolderName !== null && (
        <div className="flex items-center gap-2 rounded-xl border border-moss-line bg-white p-3">
          <input
            type="text"
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCreateFolder()}
            placeholder="Folder name"
            className="flex-1 rounded-lg border border-moss-line px-3 py-1.5 text-sm outline-none focus:border-forest"
          />
          <button
            type="button"
            onClick={handleCreateFolder}
            disabled={creatingFolder || !newFolderName.trim()}
            className="rounded-lg bg-forest-deep px-3.5 py-1.5 text-xs font-semibold text-[#FBF8F0] disabled:opacity-60"
          >
            {creatingFolder ? "Creating…" : "Create"}
          </button>
          <button
            type="button"
            onClick={() => setNewFolderName(null)}
            className="rounded-lg border border-moss-line px-3.5 py-1.5 text-xs font-semibold text-ink"
          >
            Cancel
          </button>
        </div>
      )}

      {pendingUpload && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-moss-line bg-white p-3">
          <span className="text-sm text-ink">
            {pendingUpload.length} file{pendingUpload.length === 1 ? "" : "s"} selected — category:
          </span>
          <select
            value={uploadCategoryId}
            onChange={(e) => setUploadCategoryId(e.target.value)}
            className="rounded-lg border border-moss-line px-2.5 py-1.5 text-sm outline-none focus:border-forest"
          >
            <option value="">Uncategorized</option>
            {categories.map((c) => (
              <option key={c.documentCategoryId} value={c.documentCategoryId}>
                {c.categoryName}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={confirmUpload}
            disabled={uploading}
            className="rounded-lg bg-forest-deep px-3.5 py-1.5 text-xs font-semibold text-[#FBF8F0] disabled:opacity-60"
          >
            {uploading ? "Uploading…" : "Upload"}
          </button>
          <button
            type="button"
            onClick={() => {
              setPendingUpload(null);
              if (fileInputRef.current) fileInputRef.current.value = "";
            }}
            disabled={uploading}
            className="rounded-lg border border-moss-line px-3.5 py-1.5 text-xs font-semibold text-ink"
          >
            Cancel
          </button>
        </div>
      )}

      {error && <p className="text-sm text-[#d03b3b]">{error}</p>}

      {loading ? (
        <div className="flex h-32 items-center justify-center rounded-2xl border border-dashed border-moss-line text-sm text-ink-soft">
          Loading…
        </div>
      ) : files.length === 0 ? (
        <div className="flex h-32 items-center justify-center rounded-2xl border border-dashed border-moss-line text-sm text-ink-soft">
          This folder is empty.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-moss-line bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-moss-line bg-[#FAF8F2] text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Modified</th>
                <th className="px-5 py-3">Size</th>
              </tr>
            </thead>
            <tbody>
              {files.map((f) => (
                <tr key={f.id} className="border-b border-moss-line last:border-0 hover:bg-[#FAF8F2]">
                  <td className="px-5 py-3">
                    {f.isFolder ? (
                      <button
                        type="button"
                        onClick={() => openFolder(f)}
                        className="flex items-center gap-2 font-medium text-ink hover:text-forest"
                      >
                        <span aria-hidden="true">📁</span> {f.name}
                      </button>
                    ) : (
                      <a
                        href={f.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 text-ink hover:text-forest"
                      >
                        <span aria-hidden="true">📄</span> {f.name}
                      </a>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    {!f.isFolder &&
                      (f.documentId ? (
                        <select
                          value={f.documentCategoryId ?? ""}
                          onChange={(e) => handleRecategorize(f, e.target.value)}
                          className="rounded-md border border-moss-line bg-white px-2 py-1 text-xs text-ink outline-none focus:border-forest"
                        >
                          <option value="">Uncategorized</option>
                          {categories.map((c) => (
                            <option key={c.documentCategoryId} value={c.documentCategoryId}>
                              {c.categoryName}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-ink-soft" title="Only files uploaded through this app can be categorized">
                          —
                        </span>
                      ))}
                  </td>
                  <td className="px-5 py-3 text-ink-soft">
                    {new Date(f.modifiedTime).toLocaleDateString()}
                  </td>
                  <td className="px-5 py-3 text-ink-soft">{f.isFolder ? "—" : formatBytes(f.size)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
