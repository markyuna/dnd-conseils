// src/app/api/contact/upload-urls/route.ts
// Issues signed upload URLs so visitors can send files straight to the private
// Supabase bucket (bypasses the serverless body-size limit). The bucket itself
// also enforces size and MIME type.

import { randomUUID } from "crypto";
import { NextResponse } from "next/server";

import {
  ALLOWED_EXTENSIONS,
  ATTACHMENTS_BUCKET,
  ATTACHMENT_PREFIX,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_SIZE,
  getExtension,
} from "@/lib/attachments";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeName(name: string) {
  const ext = getExtension(name);
  const base = name
    .slice(0, name.length - (ext ? ext.length + 1 : 0))
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

  return `${base || "document"}.${ext}`;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const files: unknown = body?.files;

  if (!Array.isArray(files) || files.length === 0) {
    return NextResponse.json(
      { success: false, error: "Aucun fichier" },
      { status: 400 }
    );
  }

  if (files.length > MAX_ATTACHMENTS) {
    return NextResponse.json(
      { success: false, error: `${MAX_ATTACHMENTS} fichiers maximum` },
      { status: 400 }
    );
  }

  const folder = `${ATTACHMENT_PREFIX}${randomUUID()}`;
  const uploads: { path: string; token: string }[] = [];

  for (const [index, file] of files.entries()) {
    const name = typeof file?.name === "string" ? file.name : "";
    const size = Number(file?.size);
    const ext = getExtension(name);

    if (!ALLOWED_EXTENSIONS[ext]) {
      return NextResponse.json(
        { success: false, error: `Format non accepté : ${name}` },
        { status: 400 }
      );
    }

    if (!Number.isFinite(size) || size <= 0 || size > MAX_ATTACHMENT_SIZE) {
      return NextResponse.json(
        { success: false, error: `Fichier trop volumineux : ${name}` },
        { status: 400 }
      );
    }

    const path = `${folder}/${index + 1}-${safeName(name)}`;
    const { data, error } = await supabaseAdmin.storage
      .from(ATTACHMENTS_BUCKET)
      .createSignedUploadUrl(path);

    if (error || !data) {
      console.error("Signed upload URL error:", error);
      return NextResponse.json(
        { success: false, error: "Envoi de fichiers indisponible" },
        { status: 500 }
      );
    }

    uploads.push({ path: data.path, token: data.token });
  }

  return NextResponse.json({ success: true, uploads });
}
