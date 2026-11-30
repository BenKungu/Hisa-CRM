import { useState, useContext, useEffect } from "react";
import { Link } from "react-router-dom";
import { OverlayScrollbarsComponent } from "overlayscrollbars-react";
import "overlayscrollbars/overlayscrollbars.css";
import { Appcontext } from "../context/AppContext";
import { useLocation } from "react-router-dom";
import { 
  Home,           
  Briefcase,
  FileText,         
  UserPlus,       
  Users,         
  UserCheck,     
  Lock, 
  CheckCircle,
  RefreshCw,
  Box,
  DollarSign, 
  Anchor,
  Shield,
  Umbrella,

} from "react-feather";

import { all_routes } from "../../routes/all_routes";

const SidebarNav = () => {

  const location = useLocation();
  const pathname = location.pathname;

  const { setIsAuth } = useContext(Appcontext);
  const [, setSideMenu] = useState("");

  const [isSidebarExpanded, _setSidebarExpanded] = useState(false);
  const [isMouseOverSidebar, setMouseOverSidebar] = useState(false);

  // Auto-expand submenus based on current pathname
  useEffect(() => {
    if (pathname?.includes("invoicerepot")) {
      setSideMenu("reports");
    }
    if (pathname?.includes("404") || pathname?.includes("500")) {
      setSideMenu("errorpages");
    }
    if (pathname?.includes("basic-input") || pathname?.includes("form-input-group") || pathname?.includes("form-horizontal") || pathname?.includes("form-vertical") || pathname?.includes("form-mask") || pathname?.includes("form-validation")) {
      setSideMenu("forms");
    }
    if (pathname?.includes("tables-basic") || pathname?.includes("data-tables")) {
      setSideMenu("tables");
    }
    if (pathname?.includes("multilevel")) {
      setSideMenu("multilevel");
    }
  }, [pathname]);

  useEffect(() => {
    if (
      isMouseOverSidebar &&
      document.body.classList.contains("mini-sidebar")
    ) {
      document.body.classList.add("expand-menu");
      return;
    }
    document.body.classList.remove("expand-menu");
  }, [isMouseOverSidebar]);

  // ---- Mobile: close the slide-in sidebar after navigating or tapping outside ----
  // (desktop keeps the sidebar and page side by side; "slide-nav" only has effect below 992px)
  const isMobileView = () => window.matchMedia("(max-width: 991.98px)").matches;
  const closeMobileSidebar = () => document.body.classList.remove("slide-nav");

  useEffect(() => {
    if (isMobileView()) closeMobileSidebar();
  }, [pathname]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (!document.body.classList.contains("slide-nav") || !isMobileView()) return;
      const target = e.target as HTMLElement;
      if (target.closest(".sidebar") || target.closest("#mobile_btn")) return;
      closeMobileSidebar();
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, []);

  // Tapping a menu item (even the current page) closes the sidebar on mobile
  const handleMenuClick = (e: React.MouseEvent) => {
    if (isMobileView() && (e.target as HTMLElement).closest("a")) closeMobileSidebar();
  };

  const HandleMouseEnter = () => {
    setMouseOverSidebar(true);
  };

  const HandleMouseLeave = () => {
    setMouseOverSidebar(false);
  };

  return (
    <>
      <div
        className={`sidebar ${isSidebarExpanded ? "" : "hidden"}`}
        id="sidebar"
        onMouseEnter={HandleMouseEnter}
        onMouseLeave={HandleMouseLeave}
      >
        <OverlayScrollbarsComponent
          options={{
            scrollbars: {
              autoHide: "scroll",
              autoHideDelay: 1000,
              theme: "os-theme-dark"
            },
            overflow: {
              x: "hidden",
              y: "scroll"
            }
          }}
          style={{ height: "100%" }}
        >
          <div className="sidebar-inner slimscroll">
            <div id="sidebar-menu" className="sidebar-menu" onClick={handleMenuClick}>
              <ul>
                <li className="menu-title">
                  <span className="menu-title__full">MAIN</span>
                  <span className="menu-title__short">MN</span>
                </li>
                <li className={pathname === all_routes.adminDashboard ? "active" : ""}>
                  <Link to="/admin-dashboard">
                    <Home size={16} />
                    <span>Dashboard</span>
                  </Link>
                </li>
                <li className={pathname?.includes("clients") ? "active" : ""}>
                  <Link to="/clients">
                    <Users size={16} /> <span>Clients</span>
                  </Link>
                </li>
                <li className="menu-title">
                  <span className="menu-title__full">ABSA</span>
                  <span className="menu-title__short">AB</span>
                </li>
                <li className={pathname?.includes("/businesses") ? "active" : ""}>
                  <Link to="/businesses">
                    <Briefcase size={16} /> <span>Policies</span>
                  </Link>
                </li>
                <li className={pathname?.includes("outlook") ? "active" : ""}>
                  <Link to="/outlook">
                    <RefreshCw size={16} /> <span>Outlook</span>
                  </Link>
                </li>
                <li className={pathname?.includes("agents") ? "active" : ""}>
                  <Link to="/agents">
                    <UserPlus size={16} />
                    <span>Agents</span>
                  </Link>
                </li>
                <li className={pathname?.includes("policy-type") ? "active" : ""}>
                  <Link to="/policy-types">
                    <Box size={16} /> <span>Products</span>
                  </Link>
                </li>
                 <li className={pathname?.startsWith("/applications") ? "active" : ""}>
                  <Link to="/applications">
                    <FileText size={16} /> <span>Applications</span>
                  </Link>
                </li>
                <li className="menu-title">
                  <span className="menu-title__full">OLD MUTUAL</span>
                  <span className="menu-title__short">OM</span>
                </li>
                <li className={pathname?.includes("/om-policies") ? "active" : ""}>
                  <Link to="/om-policies">
                    <Shield size={16} /> <span>Contracts</span>
                  </Link>
                </li>
                <li className={pathname?.includes("mmf") ? "active" : ""}>
                  <Link to="/mmf">
                    <DollarSign size={16} />
                    <span>Mmf</span>
                  </Link>
                </li>
                <li className={pathname?.includes("/om-applications") ? "active" : ""}>
                  <Link to="/om-applications">
                    <Anchor size={16} /> <span>Applications</span>
                  </Link>
                </li>
                <li className="menu-title">
                  <span className="menu-title__full">GI & MEDICAL</span>
                  <span className="menu-title__short">GM</span>
                </li>
                <li className={pathname?.includes("/gi-policies") ? "active" : ""}>
                  <Link to="/gi-policies">
                    <Umbrella size={16} /> <span>Businesses</span>
                  </Link>
                </li>
                <li className="menu-title">
                  <span className="menu-title__full">Auth</span>
                  <span className="menu-title__short">AT</span>
                </li>
                <li className={pathname?.includes("whitelist") ? "active" : ""}>
                  <Link to="/whitelist">
                    <CheckCircle size={16} /> <span>Whitelist</span>
                  </Link>
                </li>
                <li className={pathname?.includes("profile") ? "active" : ""}>
                  <Link to="/profile">
                    <UserCheck size={16} /> <span>Profile</span>
                  </Link>
                </li>
                <li className={pathname?.includes("lockscreen") ? "active" : ""}>
                  <Link to="/lockscreen" onClick={() => setIsAuth("admin")}>
                    <Lock size={16} /> <span>Lock Screen</span>
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </OverlayScrollbarsComponent>
      </div>
    </>
  );
};

export default SidebarNav;

