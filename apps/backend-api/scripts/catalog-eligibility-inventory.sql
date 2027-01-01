-- Count-only, compatible with the current consolidated prefix before and
-- after #57. Run within BEGIN TRANSACTION READ ONLY; ... COMMIT.
-- No IDs, free-text fields, image URLs or user details leave the database.
WITH product_flags AS (
  SELECT
    p.type::text AS product_type,
    p.is_active,
    p.publication_status::text,
    p.deleted_at IS NOT NULL AS deleted,
    p.category_id IS NOT NULL AS has_category,
    p.dosage_form_id IS NOT NULL AS has_dosage_form,
    NULLIF(btrim(p.indication), '') IS NOT NULL AS has_indication,
    NULLIF(btrim(p.composition), '') IS NOT NULL AS has_composition,
    NULLIF(btrim(p.package), '') IS NOT NULL AS has_package,
    NULLIF(btrim(p.flavour), '') IS NOT NULL AS has_flavour,
    NULLIF(btrim(p.atc_classification), '') IS NOT NULL AS has_atc,
    CASE WHEN jsonb_typeof(p.dosages) = 'array' THEN jsonb_array_length(p.dosages) > 0 ELSE false END AS has_dosages,
    (SELECT count(*) FROM public.product_images i WHERE i.product_id = p.id) AS image_count,
    (SELECT count(*) FROM public.product_warnings w WHERE w.product_id = p.id) AS warning_count,
    coalesce((to_jsonb(p) ->> 'catalog_eligible')::boolean, false) AS catalog_eligible,
    NULLIF(btrim(to_jsonb(p) ->> 'description'), '') IS NOT NULL AS has_general_description
  FROM public.products p
), flags AS (
  SELECT *, (has_dosage_form OR has_indication OR has_composition OR has_package OR
              has_flavour OR has_atc OR has_dosages OR warning_count > 0) AS has_legacy_clinical_fields
  FROM product_flags
), groups AS (
  SELECT product_type, is_active, publication_status, deleted, has_legacy_clinical_fields,
         count(*) AS products, count(*) FILTER (WHERE catalog_eligible) AS eligible
  FROM flags
  GROUP BY product_type, is_active, publication_status, deleted, has_legacy_clinical_fields
)
SELECT jsonb_build_object(
  'products', count(*),
  'eligible', count(*) FILTER (WHERE catalog_eligible),
  'publicly_eligible', count(*) FILTER (WHERE catalog_eligible AND is_active AND publication_status='PUBLISHED' AND NOT deleted),
  'general_description', count(*) FILTER (WHERE has_general_description),
  'legacy_clinical_fields', count(*) FILTER (WHERE has_legacy_clinical_fields),
  'category_assignments', count(*) FILTER (WHERE has_category),
  'dosage_form_assignments', count(*) FILTER (WHERE has_dosage_form),
  'indication', count(*) FILTER (WHERE has_indication),
  'composition', count(*) FILTER (WHERE has_composition),
  'package', count(*) FILTER (WHERE has_package),
  'flavour', count(*) FILTER (WHERE has_flavour),
  'atc', count(*) FILTER (WHERE has_atc),
  'dosages', count(*) FILTER (WHERE has_dosages),
  'image_references', coalesce(sum(image_count),0),
  'warning_references', coalesce(sum(warning_count),0),
  'by_state', (SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY product_type,is_active,publication_status,deleted,has_legacy_clinical_fields),'[]'::jsonb) FROM groups g)
) AS inventory FROM flags;
