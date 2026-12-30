// "Attachments" tab shared by Leads, Enquiries and Quotations.
// Several files at a time; a failed file is reported and the rest carry on.

import { errorMessage } from "@/api/client";
import { attachmentUrl, type Attachment } from "@/api/common";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { Button, EmptyState, ErrorState, IconButton, LoadingState, RecordCard } from "@/components/ui/kit";
import { formatDateTime } from "@/lib/format";
import { pickAnyFiles, pickCameraPhoto, type UploadFile } from "@/lib/upload";
import { toast } from "@/store/toastStore";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";

type Api = {
  getAttachments: (id: number) => Promise<Attachment[]>;
  uploadAttachment: (parentId: number, file: UploadFile) => Promise<any>;
  deleteAttachment: (id: number) => Promise<any>;
};

export default function Attachments({ parentId, api }: { parentId: number | undefined; api: Api }) {
  const [rows, setRows] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  /** Last result, kept on the tab so it can't be missed. */
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!parentId) return;
    setLoading(true);
    setError(null);
    try {
      setRows(await api.getAttachments(parentId));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [parentId, api]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!parentId) {
    return <EmptyState icon="save-outline" title="Save first" hint="Save the record first, then upload attachments." />;
  }

  /** uploadAttachment(): one file after another; a failed file is reported and the rest carry on. */
  const upload = async (files: UploadFile[]) => {
    if (!files.length) return;
    const failed: string[] = [];
    for (let i = 0; i < files.length; i++) {
      setProgress(`Uploading ${i + 1}/${files.length}…`);
      try {
        await api.uploadAttachment(parentId, files[i]);
      } catch (e) {
        console.warn("[attachments] upload failed", files[i].name, e);
        failed.push(`${files[i].name} (${errorMessage(e, "error")})`);
      }
    }
    setProgress(null);
    const ok = files.length - failed.length;
    const parts: string[] = [];
    if (ok) parts.push(`${ok} file${ok > 1 ? "s" : ""} uploaded`);
    if (failed.length) parts.push(`Not uploaded: ${failed.join("; ")}`);
    setStatus({ ok: !failed.length, text: parts.join(". ") });
    if (ok) toast.success(`${ok} file${ok > 1 ? "s" : ""} uploaded`);
    if (failed.length) toast.error(`Not uploaded: ${failed.join("; ")}`);
    void load();
  };

  const choose = async (from: "files" | "camera") => {
    setStatus(null);
    try {
      if (from === "files") {
        const files = await pickAnyFiles();
        if (!files.length) return; // cancelled
        await upload(files);
      } else {
        const photo = await pickCameraPhoto();
        if (!photo) return; // cancelled
        await upload([photo]);
      }
    } catch (e) {
      // permission refused, no camera (simulator), picker could not open …
      console.warn("[attachments] picker failed", e);
      const text = errorMessage(e, from === "camera" ? "Could not open the camera" : "Could not open the file picker");
      setStatus({ ok: false, text });
      toast.error(text);
    }
  };

  const remove = async () => {
    if (!deleteId) return;
    try {
      await api.deleteAttachment(deleteId);
      void load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDeleteId(null);
    }
  };

  return (
    <View>
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
        <Button label="Choose Files" icon="attach" onPress={() => void choose("files")} disabled={!!progress} style={{ flex: 1 }} />
        <Button label="Camera" icon="camera-outline" variant="outline" onPress={() => void choose("camera")} disabled={!!progress} />
      </View>
      {progress ? <Text style={{ marginBottom: 8 }}>{progress}</Text> : null}
      {status ? <Text style={{ marginBottom: 8, color: status.ok ? "#198754" : "#dc3545" }}>{status.text}</Text> : null}
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {!loading && !error && rows.length === 0 ? <EmptyState title="No attachments" /> : null}
      {rows.map((a) => (
        <RecordCard
          key={a.id}
          title={a.originalName || a.filename || "File"}
          lines={[a.createdAt ? formatDateTime(a.createdAt) : null]}
          onPress={() => {
            const url = attachmentUrl(a);
            if (url) void WebBrowser.openBrowserAsync(url);
          }}
          right={<IconButton icon="trash-outline" color="#dc3545" label="Delete" onPress={() => setDeleteId(a.id)} />}
        />
      ))}
      <ConfirmDialog
        visible={deleteId !== null}
        title="Delete attachment"
        message="Delete this file?"
        onCancel={() => setDeleteId(null)}
        onConfirm={() => void remove()}
      />
    </View>
  );
}
