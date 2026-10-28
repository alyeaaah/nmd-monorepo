import { DeleteOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import {
  Alert,
  Avatar,
  Card,
  Input,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import type {
  ProductCategoryOptionDto,
  ProductListItemDto,
} from "@repo/shared-schema/v1";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useAuthSession } from "../../hooks/useAuth";
import { useConfirm } from "../../components/confirm";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  refreshAfterProductMutation,
  useDeleteProduct,
  useProductCategoryOptions,
  useProductList,
} from "../../hooks/products";
import {
  formatCategoryName,
  formatDosageForm,
  formatProductType,
  productListQueryFromSearch,
  productTypeColor,
  productTypeFilterFromTypes,
  publicationColor,
  statusColor,
  updateSearchParams,
  type ProductStatusFilter,
  type ProductTypeFilter,
} from "./productListHelpers";
import { imageResizerDimension } from "@repo/ui/utils/image";
import { Button } from "@repo/ui";

const { Paragraph, Text, Title } = Typography;

const FALLBACK_THUMBNAIL =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="#e5e7eb"/><text x="50%" y="54%" font-size="20" text-anchor="middle" fill="#9ca3af">?</text></svg>',
  );

function ProductThumbnail({ url, name }: { url: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  const src = url && !failed ? imageResizerDimension(url, 300, "w") : FALLBACK_THUMBNAIL;

  return (
    <Avatar
      shape="square"
      size={48}
      src={src}
      alt={`${name} thumbnail`}
      onError={() => {
        setFailed(true);
        return true;
      }}
    />
  );
}

function ProductActions({
  onDeleted,
  product,
  returnTo,
}: {
  onDeleted: (product: ProductListItemDto) => Promise<void>;
  product: ProductListItemDto;
  returnTo: string;
}) {
  const { can } = useAuthSession();
  const confirm = useConfirm();
  const deleteProduct = useDeleteProduct(product.id);
  const isDeletingRef = useRef(false);
  const canEdit = can("products.update");
  const canDelete = can("products.delete");

  const handleDelete = () => {
    if (!canDelete || isDeletingRef.current) return;

    // Errors are shown inside the dialog; it stays open so the user can retry.
    void confirm({
      intent: "delete",
      title: `Delete ${product.name}?`,
      description:
        "This removes the product from the catalogue. This action cannot be undone.",
      onConfirm: async () => {
        try {
          isDeletingRef.current = true;
          await deleteProduct.mutateAsync(undefined);
          await onDeleted(product);
        } finally {
          isDeletingRef.current = false;
        }
      },
    });
  };

  return (
    <Space size={8}>
      {canEdit ? (
        <Link
          to={`/products/${product.id}/edit?returnTo=${encodeURIComponent(returnTo)}`}
          aria-label={`Edit ${product.name}`}
        >
          <Button icon={<EditOutlined />} size="sm" variant="primary">
            Edit
          </Button>
        </Link>
      ) : null}
      {canDelete ? (
        <Button
          className="!p-2"
          icon={<DeleteOutlined />}
          disabled={isDeletingRef.current}
          loading={deleteProduct.isLoading}
          size="sm"
          onClick={handleDelete}
          aria-label={`Delete ${product.name}`}
        />
      ) : null}
    </Space>
  );
}

export function ProductListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { can } = useAuthSession();
  const returnTo = `${location.pathname}${location.search}`;
  const query = useMemo(
    () => productListQueryFromSearch(searchParams),
    [searchParams],
  );
  const [searchValue, setSearchValue] = useState(query.q ?? "");
  const productList = useProductList(query);
  const categoryOptions = useProductCategoryOptions(100);
  const apiError = productList.error
    ? toDashboardApiError(productList.error)
    : null;
  const categoryApiError = categoryOptions.error
    ? toDashboardApiError(categoryOptions.error)
    : null;
  const rows = productList.data?.data ?? [];
  const total = productList.data?.meta.total ?? 0;
  const isInitialLoading = productList.isLoading && !productList.data;
  const statusFilterValue: ProductStatusFilter =
    query.publicationStatus ?? "all";
  const typeFilterValue = productTypeFilterFromTypes(query.type);
  const hasFilters = Boolean(
    query.q ||
    query.categoryId ||
    query.publicationStatus ||
    typeFilterValue !== "internal",
  );

  useEffect(() => {
    setSearchValue(query.q ?? "");
  }, [query.q]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const nextSearch = searchValue.trim();
      if ((query.q ?? "") === nextSearch) return;

      setSearchParams(
        updateSearchParams(searchParams, {
          q: nextSearch || undefined,
          page: "1",
        }),
      );
    }, 300);

    return () => window.clearTimeout(handle);
  }, [query.q, searchParams, searchValue, setSearchParams]);

  const setStatusFilter = (value: ProductStatusFilter) => {
    setSearchParams(
      updateSearchParams(searchParams, {
        publicationStatus: value === "all" ? undefined : value,
        page: "1",
      }),
    );
  };

  const setTypeFilter = (value: ProductTypeFilter) => {
    setSearchParams(
      updateSearchParams(searchParams, {
        type: value === "internal" ? undefined : value,
        page: "1",
      }),
    );
  };

  const setCategoryFilter = (value: string | undefined) => {
    setSearchParams(
      updateSearchParams(searchParams, {
        categoryId: value,
        page: "1",
      }),
    );
  };

  const handleProductDeleted = async (product: ProductListItemDto) => {
    const currentPage = query.page ?? 1;
    const shouldMoveToPreviousPage = rows.length === 1 && currentPage > 1;

    if (shouldMoveToPreviousPage) {
      setSearchParams(
        updateSearchParams(searchParams, {
          page: String(currentPage - 1),
        }),
      );
    }

    message.success(`${product.name} deleted.`);
    await refreshAfterProductMutation(queryClient, {
      productId: product.id,
      removeDetail: true,
    }).catch(() => {
      message.warning(
        "Product deleted. Refresh the list if the row is still visible.",
      );
    });
  };

  const categoryFilterOptions = [
    { value: "all", label: "All Categories" },
    ...((categoryOptions.data?.data ?? []) as ProductCategoryOptionDto[]).map(
      (category) => ({
        value: category.id,
        label: category.name,
      }),
    ),
  ];

  const columns: ColumnsType<ProductListItemDto> = [
    {
      title: "No.",
      key: "number",
      width: 64,
      align: "center",
      render: (_value, _product, index) => {
        const page = productList.data?.meta.page ?? query.page ?? 1;
        const pageSize =
          productList.data?.meta.pageSize ?? query.pageSize ?? 20;
        return (page - 1) * pageSize + index + 1;
      },
    },
    {
      title: "Product",
      dataIndex: "name",
      key: "name",
      width: 320,
      render: (_value, product) => (
        <Space align="center">
          <ProductThumbnail url={product.primaryImageUrl} name={product.name} />
          <Space direction="vertical" size={0}>
            <strong>{product.name}</strong>
            <Text className="text-xs" type="secondary">
              {formatDosageForm(product.dosageForm)}
            </Text>
          </Space>
        </Space>
      ),
    },
    {
      title: "Type",
      dataIndex: "type",
      key: "type",
      render: (_value, product) => (
        <Tag color={productTypeColor(product.type)}>
          {formatProductType(product.type)}
        </Tag>
      ),
    },
    {
      title: "Category",
      dataIndex: "category",
      key: "category",
      render: (_value, product) => formatCategoryName(product.category),
    },
    {
      title: "Status",
      key: "status",
      render: (_value, product) => (
        <Space size={[4, 4]} wrap>
          <Tag color={statusColor(product.isActive)}>
            {product.isActive ? "Active" : "Inactive"}
          </Tag>
          <Tag color={publicationColor(product.publicationStatus)}>
            {product.publicationStatus === "PUBLISHED" ? "Published" : "Draft"}
          </Tag>
        </Space>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 150,
      render: (_value, product) => (
        <ProductActions
          onDeleted={handleProductDeleted}
          product={product}
          returnTo={returnTo}
        />
      ),
    },
  ];

  const emptyDescription = hasFilters
    ? "No products match the current search or filters."
    : "No products have been created yet.";

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          Products
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage the product catalogue, publication state, and product details.
        </Paragraph>
      </div>

      <Card>
        <div className="mb-4 flex flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap gap-3 sm:w-9/12">
            <Input.Search
              allowClear
              className="w-[min(100%,320px)]"
              value={searchValue}
              placeholder="Search product name"
              onChange={(event) => setSearchValue(event.target.value)}
              onSearch={(value) => setSearchValue(value)}
            />
            <Select
              className="w-[150px]"
              value={statusFilterValue}
              options={[
                { value: "all", label: "All Status" },
                { value: "DRAFT", label: "Draft" },
                { value: "PUBLISHED", label: "Published" },
              ]}
              onChange={setStatusFilter}
            />
            <Select
              aria-label="Filter by type"
              className="w-[150px]"
              value={typeFilterValue}
              options={[
                { value: "internal", label: "Internal" },
                { value: "external", label: "External" },
                { value: "all", label: "All Types" },
              ]}
              onChange={setTypeFilter}
            />
            <Select
              allowClear
              className="w-[200px]"
              loading={categoryOptions.isLoading}
              value={query.categoryId ?? "all"}
              options={categoryFilterOptions}
              onChange={(value) =>
                setCategoryFilter(value === "all" ? undefined : value)
              }
            />
          </div>
          {can("products.create") ? (
            <Link
              to={`/products/create?returnTo=${encodeURIComponent(returnTo)}`}
            >
              <Button className="!rounded-full" icon={<PlusOutlined />}>
                Add Data
              </Button>
            </Link>
          ) : null}
        </div>

        <div className="mb-3 text-sm text-slate-500">
          {productList.isFetching && !isInitialLoading
            ? "Refreshing products..."
            : `Showing ${rows.length} of ${total} products`}
        </div>

        {
          productList.isError ? (
            <Alert
              className="mb-4"
              type="error"
              showIcon
              message={apiError?.message ?? "Unable to load products."}
              action={
                <Button size="md" shape="round" onClick={() => void productList.refetch()}>
                  Retry
                </Button>
              }
            />
          ) : null
        }

        {
          categoryOptions.isError ? (
            <Alert
              className="mb-4"
              type="warning"
              showIcon
              message={
                categoryApiError?.message ?? "Unable to load category filters."
              }
            />
          ) : null
        }

        <ResponsiveTable
          className="[&_.ant-table-thead>tr>th]:!font-semibold [&_.ant-table-thead>tr>th]:!text-[13px] [&_.ant-table-tbody>tr>td]:!font-sans [&_.ant-table-tbody>tr>td]:!text-[14px] [&_.ant-table-tbody>tr>td]:!font-normal [&_.ant-table-tbody>tr>td_.ant-typography]:!font-sans [&_.ant-table-tbody>tr>td_.ant-typography]:!text-[14px] [&_.ant-table-tbody>tr>td_.ant-typography]:!font-normal"
          rowKey="id"
          columns={columns}
          dataSource={productList.isError ? [] : rows}
          scroll={{ x: "max-content" }}
          loading={isInitialLoading}
          locale={{ emptyText: emptyDescription }}
          pagination={{
            current: productList.data?.meta.page ?? query.page,
            pageSize: productList.data?.meta.pageSize ?? query.pageSize,
            total,
            showSizeChanger: true,
            showTotal: (count, range) =>
              count === 0
                ? "No products"
                : `${range[0]}-${range[1]} of ${count} products`,
            onChange: (page, pageSize) => {
              setSearchParams(
                updateSearchParams(searchParams, {
                  page: String(page),
                  pageSize: String(pageSize),
                }),
              );
            },
          }}
        />
      </Card >
    </div >
  );
}
