// src/services/contact.ts

import { ATTACHMENTS_BUCKET, type LeadAttachment } from "@/lib/attachments";
import { supabase } from "@/lib/supabase";
import { trackEvent } from "@/lib/track";

type ContactRequestPayload = {
  name: string;
  email: string;
  phone?: string;
  requestType?: string;
  request_type?: string;
  offer?: string;
  projectType?: string;
  project_type?: string;
  typeBien?: string;
  type_bien?: string;
  surface?: string;
  lots?: string[];
  timing?: string;
  budget?: string;
  documents?: string[];
  attachments?: LeadAttachment[];
  message?: string;
  /** Champ piège anti-spam : doit rester vide. */
  website?: string;
  /** Horodatage (ms) de l'affichage du formulaire. */
  startedAt?: number;
};

type ContactRequestResponse = {
  success: boolean;
  leadId?: string;
  error?: string;
  details?: string;
};

export async function createContactRequest(payload: ContactRequestPayload) {
  const response = await fetch("/api/contact", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => null)) as
    | ContactRequestResponse
    | null;

  if (!response.ok || !data?.success) {
    console.error("Contact request API error:", data);

    throw new Error(
      data?.details ||
        data?.error ||
        "Impossible d’envoyer la demande pour le moment."
    );
  }

  trackEvent("lead_submitted");

  return data;
}
export async function uploadLeadFiles(files: File[]): Promise<LeadAttachment[]> {
  if (files.length === 0) return [];

  const response = await fetch("/api/contact/upload-urls", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      files: files.map((file) => ({ name: file.name, size: file.size })),
    }),
  });

  const data = (await response.json().catch(() => null)) as {
    success: boolean;
    error?: string;
    uploads?: { path: string; token: string }[];
  } | null;

  if (!response.ok || !data?.success || !data.uploads) {
    throw new Error(data?.error || "Envoi des fichiers impossible.");
  }

  return Promise.all(
    files.map(async (file, index) => {
      const { path, token } = data.uploads![index];

      const { error } = await supabase.storage
        .from(ATTACHMENTS_BUCKET)
        .uploadToSignedUrl(path, token, file, {
          contentType: file.type || undefined,
        });

      if (error) throw new Error(`Échec de l'envoi de ${file.name}`);

      return { path, name: file.name, size: file.size, type: file.type };
    })
  );
}
