export type Language = "en" | "te" | "hi";

export const TRANSLATIONS: Record<
  Language,
  {
    dashboardTitle: string;
    dashboardSubtitle: string;
    totalReports: string;
    pendingReports: string;
    resolvedReports: string;
    recentReports: string;
    searchPlaceholder: string;
    allStatuses: string;
    allCategories: string;
    noReports: string;
    reportNew: string;
    viewTimeline: string;
    timelineTitle: string;
    loading: string;
  }
> = {
  en: {
    dashboardTitle: "My Dashboard",
    dashboardSubtitle: "Track the status and progress timeline of your reported civic issues.",
    totalReports: "Total Reports",
    pendingReports: "Open / Pending",
    resolvedReports: "Resolved",
    recentReports: "My Complaints",
    searchPlaceholder: "Search by title, address, or ID...",
    allStatuses: "All Statuses",
    allCategories: "All Categories",
    noReports: "No complaints match your filters yet.",
    reportNew: "Report Issue",
    viewTimeline: "View Timeline",
    timelineTitle: "Complaint Progress Timeline",
    loading: "Loading complaints...",
  },
  te: {
    dashboardTitle: "నా డాష్‌బోర్డ్",
    dashboardSubtitle: "మీరు నివేదించిన పౌర సమస్యల స్థితి మరియు పురోగతిని ట్రాక్ చేయండి.",
    totalReports: "మొత్తం ఫిర్యాదులు",
    pendingReports: "పెండింగ్ / ప్రగతిలో",
    resolvedReports: "పరిష్కరించబడినవి",
    recentReports: "నా ఫిర్యాదులు",
    searchPlaceholder: "శీర్షిక లేదా చిరునామా ద్వారా శోధించండి...",
    allStatuses: "అన్ని స్థితులు",
    allCategories: "అన్ని విభాగాలు",
    noReports: "ఫిర్యాదులు కనుగొనబడలేదు.",
    reportNew: "సమస్యను నివేదించండి",
    viewTimeline: "పురోగతి చూడండి",
    timelineTitle: "ఫిర్యాదు పురోగతి టైమ్‌లైన్",
    loading: "లోడ్ అవుతోంది...",
  },
  hi: {
    dashboardTitle: "मेरा डैशबोर्ड",
    dashboardSubtitle: "अपनी दर्ज की गई नागरिक समस्याओं की स्थिति और प्रगति को ट्रैक करें।",
    totalReports: "कुल शिकायतें",
    pendingReports: "लंबित / प्रगति पर",
    resolvedReports: "समाधान हो गया",
    recentReports: "मेरी शिकायतें",
    searchPlaceholder: "शीर्षक या पते से खोजें...",
    allStatuses: "सभी स्थितियाँ",
    allCategories: "सभी श्रेणियाँ",
    noReports: "कोई शिकायत नहीं मिली।",
    reportNew: "समस्या दर्ज करें",
    viewTimeline: "प्रगति देखें",
    timelineTitle: "शिकायत प्रगति समयरेखा",
    loading: "लोड हो रहा है...",
  },
};

export function getSavedLanguage(): Language {
  if (typeof window === "undefined") return "en";
  const saved = localStorage.getItem("civic_lang");
  if (saved === "en" || saved === "te" || saved === "hi") return saved;
  return "en";
}

export function saveLanguage(lang: Language) {
  if (typeof window !== "undefined") {
    localStorage.setItem("civic_lang", lang);
  }
}
