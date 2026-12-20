"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, PlusCircle, Settings, LogOut, User, MapPin } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { useEffect } from "react";
import NotificationBell from "@/components/NotificationBell";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();

  useEffect(() => {
    if (user) {
      if (user.role === 'admin') {
        router.push('/admin');
      } else if (user.role === 'department') {
        router.push('/department');
      }
    }
  }, [user, router]);

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-foreground/60">Loading...</p>
        </div>
      </div>
    );
  }

  const navLinks = [
    { name: "My Dashboard", href: "/dashboard", icon: <LayoutDashboard size={20} /> },
    { name: "Nearby Issues", href: "/events", icon: <MapPin size={20} /> },
    { name: "Report Issue", href: "/dashboard/report", icon: <PlusCircle size={20} /> },
    { name: "Settings", href: "/dashboard/settings", icon: <Settings size={20} /> },
  ];

  return (
    <div className="flex flex-col md:flex-row bg-background min-h-screen">
      {/* Mobile Top Bar */}
      <header className="md:hidden glass m-3 mb-0 p-3 rounded-2xl flex items-center justify-between gap-2">
        <Link href="/dashboard" className="text-lg font-bold text-primary">
          Civic<span className="text-foreground">Connect</span>
        </Link>
        <div className="flex items-center gap-2">
          <NotificationBell />
          <button
            type="button"
            onClick={() => {
              logout();
              router.push('/auth/login');
            }}
            aria-label="Logout"
            className="p-2 rounded-xl text-red-600 hover:bg-red-50"
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      {/* Mobile Bottom / Quick Nav */}
      <nav aria-label="Mobile Navigation" className="md:hidden flex gap-1 px-3 pt-2 overflow-x-auto">
        {navLinks.map((link) => {
          const isActive = pathname === link.href;
          return (
            <Link
              key={link.name}
              href={link.href}
              className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 ${
                isActive ? "bg-primary text-white" : "bg-white/60 text-slate-700"
              }`}
            >
              {link.icon}
              <span>{link.name}</span>
            </Link>
          );
        })}
      </nav>

      {/* Desktop Sidebar Navigation */}
      <nav aria-label="Sidebar Navigation" className="w-64 glass m-4 border-r border-white/20 hidden md:flex flex-col flex-shrink-0">
        <div className="p-6 flex items-center justify-between">
          <h2 className="text-xl font-bold text-primary flex items-center gap-2">
            Civic<span className="text-foreground">Connect</span>
          </h2>
          <NotificationBell />
        </div>

        <ul className="flex-1 px-4 flex flex-col gap-2">
          {navLinks.map((link) => {
            const isActive = pathname === link.href;
            return (
              <li key={link.name}>
                <Link href={link.href}>
                  <div
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
                      isActive
                        ? "bg-primary text-white shadow-md"
                        : "text-foreground/70 hover:bg-white/40 hover:text-foreground"
                    }`}
                  >
                    {link.icon}
                    <span className="font-medium">{link.name}</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>

        {/* User Profile */}
        <div className="p-4 mt-auto">
          <div className="flex items-center gap-3 p-3 bg-white/30 rounded-xl mb-2">
            <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-white">
              <User size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">{user?.name || "User"}</p>
              <p className="text-xs text-foreground/60 capitalize">{user?.role?.toLowerCase() || "Citizen"}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              router.push('/auth/login');
            }}
            className="flex items-center gap-2 px-4 py-2 w-full text-red-500 hover:bg-red-500/10 rounded-xl transition-colors text-sm font-medium"
          >
            <LogOut size={18} /> Logout
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 p-4 md:p-8 overflow-y-auto">{children}</main>
    </div>
  );
}
