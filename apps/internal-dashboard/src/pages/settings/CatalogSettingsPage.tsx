import { useRef, useState } from "react";
import { Alert, Card, Switch, Typography } from "antd";
import { Button } from "@repo/ui/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { catalogSettingsApi } from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { useConfirm } from "../../components/confirm/ConfirmProvider";
import { catalogVisibilityKey } from "../../lib/catalogVisibilityKey";
import { productsKeys } from "../../hooks/products";
import { productCategoriesKeys } from "../../hooks/product-categories";

const client = createAuthenticatedZodiosClient(catalogSettingsApi);
const settingKey = ["catalog-settings"] as const;

export function CatalogSettingsPage() {
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: settingKey,
    queryFn: ({ signal }) => client.getCatalogSettings({ signal }).then(response => response.data),
    staleTime: 0,
    refetchOnWindowFocus: "always",
    retry: false,
  });
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "warning" | "error"; message: string }>();

  async function change(showProducts: boolean) {
    if (busy.current || query.isFetching || query.isError || !query.data || query.data.showProducts === showProducts) return;
    busy.current = true;
    setSaving(true);
    setFeedback(undefined);
    try {
      const result = await confirm({
        title: showProducts ? "Show products on NMDC Feed?" : "Hide products on NMDC Feed?",
        description: showProducts
          ? "Published general products will become visible to readers. Confirm inventory is ready."
          : "The public catalog will be hidden. Saved products and news remain unchanged.",
        confirmText: showProducts ? "Show products" : "Hide products",
        initialFocus: "cancel",
      });
      if (result === null) return;
      await queryClient.cancelQueries({ queryKey: settingKey });
      const { data } = await client.updateCatalogSettings({ showProducts });
      queryClient.setQueryData(settingKey, { showProducts: data.showProducts });
      await queryClient.cancelQueries({ queryKey: catalogVisibilityKey });
      queryClient.setQueryData(catalogVisibilityKey, { showProducts: data.showProducts });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: settingKey }),
        queryClient.invalidateQueries({ queryKey: catalogVisibilityKey }),
        queryClient.invalidateQueries({ queryKey: productsKeys.all, refetchType: data.showProducts ? "active" : "none" }),
        queryClient.invalidateQueries({ queryKey: productCategoriesKeys.all, refetchType: data.showProducts ? "active" : "none" }),
      ]);
      setFeedback(data.publicCacheRefresh === "revalidated"
        ? { type: "success", message: "Catalog setting saved." }
        : { type: "warning", message: "Catalog setting saved, but public cache refresh was not confirmed. Check the site and contact an administrator if cached content remains." });
    } catch {
      setFeedback({ type: "error", message: "Could not confirm the save. Review the persisted setting and retry." });
      // Do not optimistically alter the switch. A failed response may follow a
      // committed write, so read authoritative state before another attempt.
      void query.refetch();
      void queryClient.invalidateQueries({ queryKey: catalogVisibilityKey });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="catalog-settings-title" className="max-w-2xl space-y-4">
      <Typography.Title level={2} id="catalog-settings-title">Site settings</Typography.Title>
      <Card title="Catalog visibility">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <label id="show-products-label" className="font-semibold">Show products</label>
            <p className="mb-0 mt-2 text-slate-600" id="show-products-help">Show the public product catalog. News and saved catalog content are unaffected.</p>
          </div>
          <Switch
            className="!shrink-0"
            style={{ minWidth: 44 }}
            aria-labelledby="show-products-label"
            aria-describedby="show-products-help"
            checked={query.data?.showProducts === true}
            loading={saving || query.isFetching}
            disabled={saving || query.isFetching || query.isError || !query.data}
            onChange={value => void change(value)}
          />
        </div>
        {query.isError ? (
          <Alert className="mt-4" type="error" showIcon message="Unable to read the saved setting."
            action={<Button variant="outline" disabled={saving || query.isFetching} onClick={() => void query.refetch()}>Retry</Button>} />
        ) : query.data ? (
          <p className="mb-0 mt-4" role="status">Saved state: {query.data.showProducts ? "Visible" : "Hidden"}</p>
        ) : <p role="status" className="mb-0 mt-4">Loading saved state…</p>}
        {feedback && <Alert className="mt-4" showIcon {...feedback} />}
      </Card>
    </section>
  );
}
