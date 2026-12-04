CREATE OR REPLACE FUNCTION public.commerce_v2_remove_product_material(
  p_product_id uuid,
  p_material_id uuid
) RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.commerce_v2_product_materials
  WHERE product_id = p_product_id AND material_id = p_material_id;

  DELETE FROM public.commerce_v2_material_product_eligibility
  WHERE product_id = p_product_id AND material_id = p_material_id;

  UPDATE public.commerce_v2_materials
  SET product_id = (
    SELECT eligibility.product_id
    FROM public.commerce_v2_material_product_eligibility AS eligibility
    WHERE eligibility.material_id = p_material_id
    ORDER BY eligibility.created_at, eligibility.product_id
    LIMIT 1
  )
  WHERE id = p_material_id AND product_id = p_product_id;
END;
$$;

REVOKE ALL ON FUNCTION public.commerce_v2_remove_product_material(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.commerce_v2_remove_product_material(uuid, uuid) TO service_role;
