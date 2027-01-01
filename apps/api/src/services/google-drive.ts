import { randomUUID } from "node:crypto";
import { DRIVE_ROOT_FOLDER, DRIVE_STATUS_FOLDERS } from "@ledgertray/shared";
import type { InvoiceStatus } from "./demo-store";

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_API = "https://www.googleapis.com/upload/drive/v3";
const GOOGLE_FETCH_TIMEOUT_MS = 15_000;

export { DRIVE_STATUS_FOLDERS };

const escapeQueryValue = (val: string): string =>
  val.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

const findOrCreateFolder = async (
  accessToken: string,
  name: string,
  parentId?: string,
): Promise<{ id: string; webViewLink: string }> => {
  const parentClause = parentId ? ` and '${parentId}' in parents` : "";
  const q = `mimeType='application/vnd.google-apps.folder' and name='${escapeQueryValue(name)}' and trashed=false${parentClause}`;
  const listRes = await fetch(
    `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,webViewLink)&pageSize=1`,
    { headers: { authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS) },
  );
  if (!listRes.ok) {
    throw new Error(`Drive folder lookup failed (${listRes.status})`);
  }
  const listData = (await listRes.json()) as {
    files?: Array<{ id: string; webViewLink?: string }>;
  };
  const existing = listData.files?.[0];
  if (existing) {
    return {
      id: existing.id,
      webViewLink:
        existing.webViewLink ??
        `https://drive.google.com/drive/folders/${existing.id}`,
    };
  }

  const createRes = await fetch(`${DRIVE_API}/files?fields=id,webViewLink`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      name,
      mimeType: "application/vnd.google-apps.folder",
      ...(parentId ? { parents: [parentId] } : {}),
    }),
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  });
  if (!createRes.ok) {
    throw new Error(`Drive folder create failed (${createRes.status})`);
  }
  const created = (await createRes.json()) as {
    id: string;
    webViewLink?: string;
  };
  return {
    id: created.id,
    webViewLink:
      created.webViewLink ??
      `https://drive.google.com/drive/folders/${created.id}`,
  };
};

export const ensureWorkspaceRootFolder = async (
  accessToken: string,
  workspaceName: string,
): Promise<{ folderId: string; folderUrl: string }> => {
  const appRoot = await findOrCreateFolder(accessToken, DRIVE_ROOT_FOLDER);
  const wsFolder = await findOrCreateFolder(
    accessToken,
    workspaceName,
    appRoot.id,
  );
  return { folderId: wsFolder.id, folderUrl: wsFolder.webViewLink };
};

export const ensureStatusFolder = async (
  accessToken: string,
  rootFolderId: string,
  workspaceName: string,
  monthKey: string,
  status: InvoiceStatus,
): Promise<{ folderId: string; folderPath: string }> => {
  const monthFolder = await findOrCreateFolder(
    accessToken,
    monthKey,
    rootFolderId,
  );
  const statusName = DRIVE_STATUS_FOLDERS[status];
  const statusFolder = await findOrCreateFolder(
    accessToken,
    statusName,
    monthFolder.id,
  );
  return {
    folderId: statusFolder.id,
    folderPath: `${DRIVE_ROOT_FOLDER}/${workspaceName}/${monthKey}/${statusName}`,
  };
};

export const uploadInvoiceToDrive = async (
  accessToken: string,
  input: {
    folderId: string;
    fileName: string;
    mimeType: string;
    contentBase64: string;
  },
): Promise<{ fileId: string; webViewLink: string }> => {
  const boundary = `ledgertray_${randomUUID()}`;
  const metadata = JSON.stringify({
    name: input.fileName,
    parents: [input.folderId],
  });
  const fileBytes = Buffer.from(input.contentBase64, "base64");
  const safeMimeType = input.mimeType.replace(/[\r\n]+/g, "").trim() || "application/octet-stream";
  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
        `--${boundary}\r\nContent-Type: ${safeMimeType}\r\n\r\n`,
    ),
    fileBytes,
    Buffer.from(`\r\n--${boundary}--`),
  ]);

  const res = await fetch(
    `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,webViewLink`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": `multipart/related; boundary=${boundary}`,
      },
      body,
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    },
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error(`[drive] upload failed (${res.status}):`, errText.slice(0, 300));
    throw new Error(`Drive upload failed (${res.status})`);
  }
  const data = (await res.json()) as { id: string; webViewLink?: string };
  return {
    fileId: data.id,
    webViewLink:
      data.webViewLink ?? `https://drive.google.com/file/d/${data.id}/view`,
  };
};

export const moveDriveFile = async (
  accessToken: string,
  fileId: string,
  toFolderId: string,
): Promise<{ previousParentIds: string[] }> => {
  const encodedId = encodeURIComponent(fileId);
  const getRes = await fetch(`${DRIVE_API}/files/${encodedId}?fields=parents`, {
    headers: { authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  });
  if (!getRes.ok) {
    throw new Error(`Drive parent lookup failed (${getRes.status})`);
  }
  const meta = (await getRes.json()) as { parents?: string[] };
  const prevParents = meta.parents ?? [];
  const removeParents = prevParents.filter((id) => id !== toFolderId).join(",");

  const params = new URLSearchParams({ addParents: toFolderId });
  if (removeParents) params.set("removeParents", removeParents);

  const patchRes = await fetch(`${DRIVE_API}/files/${encodedId}?${params.toString()}`, {
    method: "PATCH",
    headers: { authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  });
  if (!patchRes.ok) {
    throw new Error(`Drive move failed (${patchRes.status})`);
  }
  return { previousParentIds: prevParents };
};

export const deleteDriveFile = async (
  accessToken: string,
  fileId: string,
): Promise<void> => {
  const res = await fetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Drive delete failed (${res.status})`);
  }
};

export const trashDriveFile = async (
  accessToken: string,
  fileId: string,
): Promise<void> => {
  const res = await fetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`, {
    method: "PATCH",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ trashed: true }),
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Drive trash failed (${res.status})`);
  }
};

export const downloadDriveFile = async (
  accessToken: string,
  fileId: string,
  maxBytes = 6 * 1024 * 1024,
): Promise<{ bytes: Uint8Array; mimeType: string } | null> => {
  const metaRes = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?fields=mimeType,size,trashed`,
    {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    },
  );
  if (metaRes.status === 404) return null;
  if (!metaRes.ok) {
    throw new Error(`Drive metadata read failed (${metaRes.status})`);
  }
  const meta = (await metaRes.json()) as {
    mimeType?: string;
    size?: string;
    trashed?: boolean;
  };
  if (meta.trashed) return null;
  const parsedSize = meta.size ? Number(meta.size) : 0;
  if (Number.isFinite(parsedSize) && parsedSize > maxBytes) {
    throw new Error("FILE_TOO_LARGE");
  }
  const dataRes = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    },
  );
  if (dataRes.status === 404) return null;
  if (!dataRes.ok) {
    throw new Error(`Drive file download failed (${dataRes.status})`);
  }
  const arr = new Uint8Array(await dataRes.arrayBuffer());
  if (arr.byteLength > maxBytes) {
    throw new Error("FILE_TOO_LARGE");
  }
  return {
    bytes: arr,
    mimeType: meta.mimeType || dataRes.headers.get("content-type") || "application/octet-stream",
  };
};
