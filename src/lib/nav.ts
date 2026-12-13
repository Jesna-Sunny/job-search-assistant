import {
  BarChart3,
  Briefcase,
  FileText,
  FolderGit2,
  GitBranch,
  LayoutDashboard,
  Search,
  Settings,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/find-jobs", label: "Find Jobs", icon: Search },
  { href: "/saved-jobs", label: "Saved Jobs", icon: Briefcase },
  { href: "/cv", label: "My CV", icon: FileText },
  { href: "/analyzer", label: "AI CV Analyzer", icon: Sparkles },
  { href: "/projects", label: "Project Generator", icon: FolderGit2 },
  { href: "/github", label: "GitHub Projects", icon: GitBranch },
  { href: "/tracker", label: "Application Tracker", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];
