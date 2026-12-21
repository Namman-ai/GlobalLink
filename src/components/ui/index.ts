/**
 * Bộ thành phần giao diện dùng chung (GL-33 / T06):
 * - Bảng cuộn ngang trong khung riêng cho màn hình nhỏ (NFR09)
 * - Hộp thoại xác nhận cho thao tác không hoàn tác (đăng ký lớp, lập phiếu thu - BR12)
 * - Trạng thái đang tải, danh sách rỗng, thông báo lỗi tổng quát & theo trường (NFR05, NFR06, NFR07)
 */
export const UI_COMPONENTS_STATUS = 'ready' as const;

export { AlertBanner, type AlertBannerProps, type AlertVariant } from './AlertBanner';
export { Badge, type BadgeProps, type BadgeVariant } from './Badge';
export {
  BrandLogo,
  type BrandLogoProps,
  type BrandLogoSize,
  type BrandLogoVariant,
} from './BrandLogo';
export {
  Button,
  type ButtonProps,
  type ButtonSize,
  type ButtonVariant,
} from './Button';
export {
  ConfirmDialog,
  type ConfirmDetailItem,
  type ConfirmDialogProps,
} from './ConfirmDialog';
export {
  DataTable,
  TableScrollContainer,
  type DataTableColumn,
  type DataTableProps,
  type TableScrollContainerProps,
} from './DataTable';
export { EmptyState, type EmptyStateProps } from './EmptyState';
export {
  FormField,
  SelectInput,
  TextareaInput,
  TextInput,
  type FormFieldProps,
  type SelectInputProps,
  type TextareaInputProps,
  type TextInputProps,
} from './FormField';
export {
  LoadingState,
  TableSkeleton,
  type LoadingStateProps,
  type TableSkeletonProps,
} from './LoadingState';
export { PageHeader, type PageHeaderProps } from './PageHeader';
