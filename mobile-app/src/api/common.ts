// Shared shapes and helpers for the list / follow-up / attachment endpoints
// that leads, enquiries and quotations all have.

import { api, toList } from "@/api/client";
import { appendFile, type UploadFile } from "@/lib/upload";

export type Paged<T> = { data: T[]; count: number };

/** Lists take { limit, offset, ...filters }; empty filters are left out (as the web does). */
export function pageBody(page: number, limit: number, filters: Record<string, any> = {}) {
  const body: Record<string, any> = { limit, offset: (page - 1) * limit, currentPage: page };
  Object.entries(filters).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v) ? v.length === 0 : `${v}`.trim() === "") return;
    body[k] = typeof v === "string" ? v.trim() : v;
  });
  return body;
}

export async function fetchPaged<T>(url: string, body: any): Promise<Paged<T>> {
  const res = await api.call<T[]>(url, body);
  return { data: (res.data as T[]) ?? [], count: Number(res.count ?? 0) };
}

/** One "Progress Update" (call activity) row. */
export type FollowUp = {
  id?: number;
  followType?: string;
  contactPerson?: string;
  visitDate?: string;
  nextFollowupDate?: string;
  inTime?: string;
  outTime?: string;
  callActivity?: string;
  nextAction?: string;
  createdBy?: string;
  created_by_name?: string;
  createdAt?: string;
  [key: string]: any;
};

export type Attachment = {
  id: number;
  filename?: string;
  originalName?: string;
  path?: string;
  createdAt?: string;
  [key: string]: any;
};

/**
 * prefix = "lead" | "enquiry" | "quotation"; idKey = the parent id field the
 * backend expects ("leadId" | "enquiryId" | "quotationId").
 */
export function subRecordApi(prefix: string, idKey: string) {
  return {
    getUpdates: async (id: number) =>
      toList<FollowUp>((await api.call(`${prefix}/getUpdates`, { [idKey]: id })).data),

    saveFollowUp: (parentId: number, f: FollowUp) =>
      api.call(f.id ? `${prefix}/updateFollowUp` : `${prefix}/addFollowUp`, { ...f, [idKey]: parentId }),

    getAttachments: async (id: number) =>
      toList<Attachment>((await api.call(`${prefix}/getAttachments`, { [idKey]: id })).data),

    uploadAttachment: (parentId: number, file: UploadFile) => {
      const fd = new FormData();
      fd.append(idKey, String(parentId));
      appendFile(fd, "file", file);
      return api.callForm(`${prefix}/uploadAttachment`, fd);
    },

    deleteAttachment: (id: number) => api.call(`${prefix}/deleteAttachment`, { id }),
  };
}

/** Attachment / business card link: backend sends `path` (URL prefix) + filename. */
export function attachmentUrl(a: { path?: string; filename?: string } | null | undefined): string {
  if (!a?.path || !a?.filename) return "";
  return `${a.path}${a.filename}`;
}
