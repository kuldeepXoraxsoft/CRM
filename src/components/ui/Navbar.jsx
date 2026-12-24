import { useEffect, useRef, useState } from "react";
import {
  Menu,
  ChevronDown,
  LogOut,
  Key,
  Clock,
  Search,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
// import { DarkMode, LightMode } from "@mui/icons-material";
// import { IconButton, Tooltip } from "@mui/material";
// import { useThemeMode } from "../../context/ThemeContext";

import { Avatar } from "../ui";
import NotificationBell from "../Notifications/NotificationBell";
import { OPEN_PALETTE_EVENT } from "../CommandPalette";
import { useAuth } from "../../context/AuthContext";
import { useOrganization } from "../../context/OrganizationContext";
import ConfirmDialog from "../ConfirmDialog";
import ChangePasswordModal from "../changePasswordModal";

export default function Navbar({ onMenuClick }) {
  const navigate = useNavigate();
  const { currentUser, logout } = useAuth();
  const { logoUrl } = useOrganization();
  // const { isDark, toggleTheme } = useThemeMode();

  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const menuRef = useRef(null);

  const [confirmDialog, setConfirmDialog] = useState({
    isOpen: false,
    target: null,
  });
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  
const [currentTime, setCurrentTime] = useState(new Date());

useEffect(() => {
  const timer = setInterval(() => {
    setCurrentTime(new Date());
  }, 1000);

  return () => clearInterval(timer);
}, []);

  useEffect(() => {
    function handleClick(event) {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target)
      ) {
        setIsMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClick);

    return () =>
      document.removeEventListener("mousedown", handleClick);
  }, []);

  // function goToSettings() {
  //   setIsMenuOpen(false);
  //   navigate("/settings");
  // }

  function closeConfirmDialog() {
    setConfirmDialog({
      isOpen: false,
      target: null,
    });
  }

  async function handleConfirmLogout() {
    try {
      await logout();
      navigate("/");
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      closeConfirmDialog();
    }
  }

  function handleLogout() {
    setIsMenuOpen(false);

    // Open confirmation dialog
    setConfirmDialog({
      isOpen: true,
      target: "logout",
    });
  }

  // Prevent rendering user information before auth state is restored
  if (!currentUser) {
    return (
      <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center border-b border-border bg-surface px-4 sm:px-6">
        <button
          type="button"
          onClick={onMenuClick}
          className="text-ink-muted hover:text-ink md:hidden"
          aria-label="Open sidebar"
        >
          <Menu size={22} />
        </button>
      </header>
    );
  }

  return (
    
<header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-4 border-b border-border bg-surface px-4 sm:px-6">
       <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md md:hidden">
              {/* <Users size={18} /> */}
             <img src={logoUrl} alt="" className="brand-logo" />
            </span>

      {/* Right Section */}
      <div className="ml-auto flex items-center gap-3">

        {/* <Tooltip title={isDark ? "Light Mode" : "Dark Mode"}>
  <IconButton >
    {isDark ? <LightMode /> : <DarkMode />}
  </IconButton>
</Tooltip> */}
  
{/* Live Date & Clock */}
<div className="hidden sm:flex items-center gap-2 rounded-lg border border-border bg-canvas px-3 py-1.5">
  <Clock size={18} className="text-ink-muted" />

  <div className="flex flex-col">
    <span className="text-xs font-medium text-ink-muted">
      {currentTime.toLocaleDateString("en-IN", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      })}
    </span>

    <span className="text-sm font-semibold tabular-nums text-ink">
      {currentTime.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
        timeZone: "Asia/Kolkata",
      })}
    </span>
  </div>
</div>

{/* Quick search (Ctrl+K) */}
{currentUser?.role !== "superAdmin" && (
  <button
    type="button"
    onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
    title="Search & quick actions (Ctrl+K)"
    aria-label="Search and quick actions"
    className="flex h-9 items-center gap-2 rounded-lg border border-border bg-canvas px-2.5 text-ink-muted hover:text-ink sm:px-3"
  >
    <Search size={16} />
    <span className="hidden text-xs sm:inline">Search</span>
    <kbd className="hidden rounded border border-border px-1 text-[10px] lg:inline">Ctrl K</kbd>
  </button>
)}

{/* Notifications */}
<NotificationBell />

        {/* Profile */}
        <div
          ref={menuRef}
          className="relative"
        >
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            className="flex items-center gap-2 rounded-md py-1 pl-1 pr-2 hover:bg-canvas"
          >
            <Avatar
              name={currentUser.name}
              size="sm"
            />

            <span className="hidden text-left sm:block">
              <span className="block text-sm font-medium text-ink">
                {currentUser.name}
              </span>

              <span className="block text-xs capitalize text-ink-muted">
                {currentUser.role}
              </span>
            </span>

            <ChevronDown
              size={16}
              className="hidden text-ink-faint sm:block"
            />
          </button>

          {isMenuOpen && (
            <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-lg border border-border bg-surface shadow-lg">

              {/* User Info */}
              <div className="border-b border-border px-4 py-3">
                <p className="text-sm font-medium text-ink">
                  {currentUser.name}
                </p>

                <p className="text-xs text-ink-muted">
                  {currentUser.email}
                </p>

                <p className="mt-1 text-xs capitalize text-ink-faint">
                  {currentUser.role}
                </p>
              </div>

              {/* Change Password */}
              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false);
                   setChangePasswordOpen(true)
                }}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-ink hover:bg-canvas"
              >
                <Key
                  size={16}
                  className="text-ink-faint"
                />

                Change Password
              </button>

              {/* Logout */}
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 border-t border-border px-4 py-2.5 text-left text-sm text-danger-500 hover:bg-danger-50"
              >
                <LogOut size={16} />

                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Logout Confirmation */}
      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        onClose={closeConfirmDialog}
        onConfirm={handleConfirmLogout}
        variant="danger"
        title="Sign out?"
        message="Are you sure you want to sign out of this account?"
        confirmLabel="Logout"
      />
      <ChangePasswordModal
        isOpen={changePasswordOpen}
        onClose={() => setChangePasswordOpen(false)}
        onSuccess={() => {
          // optional toast
        }}
      />
    </header>
  );
}