-- Pièces jointes des demandes (devis / diagnostic).
-- À exécuter une fois dans Supabase (SQL Editor) AVANT de déployer.

alter table public.contact_requests
  add column if not exists attachments jsonb not null default '[]'::jsonb;

-- Bucket privé : les fichiers ne sont accessibles que via des URLs signées
-- générées côté serveur (admin) ou des URLs d'upload signées (visiteurs).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'lead-documents',
  'lead-documents',
  false,
  10485760, -- 10 Mo
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
