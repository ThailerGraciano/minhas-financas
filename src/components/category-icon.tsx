import {
  Baby,
  Banknote,
  Briefcase,
  Bus,
  Car,
  Coffee,
  CreditCard,
  Droplet,
  Dumbbell,
  Fuel,
  Gamepad2,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  PawPrint,
  PiggyBank,
  Plane,
  Receipt,
  Scissors,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tag,
  Train,
  TrendingUp,
  Tv,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

export const CATEGORY_ICONS_MAP: Record<string, LucideIcon> = {
  Home,
  Car,
  ShoppingCart,
  Utensils,
  HeartPulse,
  GraduationCap,
  Sparkles,
  Gamepad2,
  PiggyBank,
  Briefcase,
  TrendingUp,
  Wallet,
  Banknote,
  Plane,
  Tv,
  Wifi,
  Smartphone,
  Coffee,
  Dumbbell,
  Tag,
  Zap,
  Droplet,
  Fuel,
  CreditCard,
  Receipt,
  Landmark,
  Wrench,
  Scissors,
  Baby,
  PawPrint,
  Bus,
  Train,
};

export const CATEGORY_ICONS_LIST = Object.entries(CATEGORY_ICONS_MAP).map(([name, Icon]) => ({
  name,
  Icon,
}));

interface CategoryIconProps {
  name: string;
  className?: string;
}

export function CategoryIcon({ name, className }: CategoryIconProps) {
  const IconComponent = CATEGORY_ICONS_MAP[name] || Tag;
  return <IconComponent className={className} />;
}
