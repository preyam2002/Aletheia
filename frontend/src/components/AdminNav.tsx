"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Vote,
  Shield,
  Settings,
} from "lucide-react";

const adminNavItems = [
  {
    href: "/admin",
    label: "Admin Settings",
    icon: Shield,
    description: "Manage admin users",
  },
  {
    href: "/admin/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    description: "View metrics & analytics",
  },
  {
    href: "/admin/oracles",
    label: "Oracle Management",
    icon: Users,
    description: "Manage oracles",
  },
  {
    href: "/admin/resolutions",
    label: "Resolutions",
    icon: Vote,
    description: "Vote on markets",
  },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav className="bg-white/5 backdrop-blur-lg border border-white/10 rounded-2xl p-2 mb-6">
      <div className="flex flex-wrap gap-2">
        {adminNavItems.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition ${
                isActive
                  ? "bg-blue-500 text-white"
                  : "text-gray-300 hover:bg-white/10 hover:text-white"
              }`}
              title={item.description}
            >
              <Icon className="w-4 h-4" />
              <span className="text-sm font-medium hidden sm:inline">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
