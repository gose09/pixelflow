/**
 * Curated lucide-react icons supported by the visual editor. The parser
 * accepts these as JSX elements when imported from "lucide-react".
 */
export const ICON_NAMES = [
  "ArrowRight", "ArrowLeft", "ArrowUpRight", "ChevronRight", "ChevronDown", "Check", "CheckCircle2", "X", "Plus", "Minus",
  "Menu", "Search", "Star", "Heart", "Mail", "Phone", "MapPin", "Calendar", "Clock", "User", "Users", "Settings",
  "Zap", "Sparkles", "Shield", "ShieldCheck", "Lock", "Globe", "Rocket", "Layers", "LayoutGrid", "Code2", "Palette",
  "Image", "Camera", "Play", "Download", "Upload", "Send", "MessageCircle", "Quote", "ShoppingCart", "CreditCard",
  "TrendingUp", "BarChart3", "PieChart", "Cloud", "Database", "Cpu", "Smartphone", "Monitor", "Github", "Twitter",
  "Linkedin", "Instagram", "Youtube", "Facebook", "Info", "HelpCircle", "Award", "Gift", "Leaf", "Sun", "Moon",
] as const;
export type IconName = (typeof ICON_NAMES)[number];
export const ICON_SET: ReadonlySet<string> = new Set(ICON_NAMES);
