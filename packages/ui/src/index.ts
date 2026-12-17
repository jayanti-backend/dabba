// @dabba/ui — import '@dabba/ui/styles.css' once in each app entry.
export { cx } from './cx';
export { formatINR } from './money';
export { APP_TIME_ZONE, formatDayTime, formatRelative } from './datetime';
export { Icon, type IconName, type IconProps } from './Icon';
export {
  Button,
  IconButton,
  type ButtonProps,
  type ButtonVariant,
  type ButtonSize,
  type IconButtonProps,
} from './components/Button';
export {
  Field,
  Select,
  Checkbox,
  type FieldProps,
  type SelectProps,
  type SelectOption,
  type CheckboxProps,
} from './components/Field';
export {
  Chip,
  Badge,
  StatusChip,
  DietTag,
  AllergenChip,
  SyncBadge,
  type ChipProps,
  type Tone,
  type OrderStatus,
  type Diet,
  type SyncStatus,
} from './components/Chip';
export { Banner, type BannerProps, type BannerTone } from './components/Banner';
export { Card, type CardProps } from './components/Card';
export { Tabs, type TabsProps, type TabItem } from './components/Tabs';
export { Stepper, type StepperProps } from './components/Stepper';
export { Table, type TableProps, type Column, type SortDir } from './components/Table';
export { EmptyState, Skeleton, Spinner, ErrorState, type EmptyStateProps } from './components/Feedback';
export { Dialog, Sheet, type DialogProps } from './components/Dialog';
export {
  SyncBar,
  defaultSyncBarMessages,
  type SyncBarProps,
  type SyncBarState,
  type SyncBarMessages,
} from './components/SyncBar';
export { Money, type MoneyProps } from './components/Money';
export { DeadlineNote, type DeadlineNoteProps } from './components/DeadlineNote';
export {
  AppHeader,
  BottomNav,
  SideNav,
  AppShell,
  Page,
  type AppHeaderProps,
  type BottomNavProps,
  type SideNavProps,
  type SideNavGroup,
  type AppShellProps,
  type PageProps,
  type NavItem,
  type LinkComponent,
} from './components/Layout';
export {
  AuthCard,
  OtpLoginForm,
  normalisePhone,
  defaultOtpLoginMessages,
  type OtpLoginFormProps,
  type OtpLoginMessages,
  type AuthCardProps,
} from './components/OtpLogin';
