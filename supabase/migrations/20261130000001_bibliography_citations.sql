-- Preserve pasted bibliographic citations alongside the existing structured APA metadata.
alter table content_references add column citation_text text not null default '';
