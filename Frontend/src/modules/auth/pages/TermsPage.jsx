import React, { useState, useEffect } from "react"
import { useNavigate, useLocation } from "react-router-dom"
import { motion } from "framer-motion"
import { ArrowLeft, FileText, Shield, Receipt, Truck, X, Loader2 } from "lucide-react"
import api from "@food/api"
import { API_ENDPOINTS } from "@food/api/config"
import { policyText } from "@/shared/utils/policyText"

export default function TermsPage({ defaultTab = "terms" }) {
  const navigate = useNavigate()
  const location = useLocation()
  const queryParams = new URLSearchParams(location.search)
  const role = queryParams.get("role") // e.g., 'restaurant' or 'delivery'
  const tabParam = queryParams.get("tab")

  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState(tabParam || defaultTab)
  const [pageContent, setPageContent] = useState("")
  const [pageTitle, setPageTitle] = useState("Terms & Conditions")

  useEffect(() => {
    const currentTabParam = new URLSearchParams(location.search).get("tab")
    if (currentTabParam && currentTabParam !== activeTab) {
      setActiveTab(currentTabParam)
    }
  }, [location.search])

  // Legal menu items
  const menuItems = [
    { id: "terms", label: "Terms of Service", icon: FileText, endpoint: "/food/pages/terms" },
    { id: "privacy", label: "Privacy Policy", icon: Shield, endpoint: "/food/pages/privacy" },
    { id: "refund", label: "Refund Policy", icon: Receipt, endpoint: "/food/pages/refund" },
    { id: "shipping", label: "Shipping Policy", icon: Truck, endpoint: "/food/pages/shipping" },
    { id: "cancellation", label: "Cancellation Policy", icon: X, endpoint: "/food/pages/cancellation" }
  ]

  useEffect(() => {
    fetchContent(activeTab)
  }, [activeTab])

  const fetchContent = async (tabId) => {
    try {
      setLoading(true)
      const currentItem = menuItems.find(item => item.id === tabId)
      if (!currentItem) return

      let fetchEndpoint = currentItem.endpoint;
      // Append _role to endpoint if a specific role is provided (e.g., terms_restaurant)
      if (role && (tabId === 'terms' || tabId === 'privacy')) {
          fetchEndpoint += `_${role}`;
      }

      const response = await api.get(fetchEndpoint)
      if (response.data?.success && response.data?.data?.content) {
        setPageTitle(response.data.data.title || currentItem.label)
        setPageContent(response.data.data.content)
      } else {
        // Fallback content if empty or endpoint failed
        setPageTitle(currentItem.label)
        setPageContent(policyText(tabId))
      }
    } catch (error) {
      console.warn(`Failed to fetch legal page for tab: ${tabId}. Using fallback content.`, error)
      const currentItem = menuItems.find(item => item.id === tabId)
      setPageTitle(currentItem?.label || "Legal Document")
      setPageContent(policyText(tabId))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans flex flex-col">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#1A1A1A] via-[#2A2A2A] to-[#1A1A1A] text-white py-10 px-6 relative overflow-hidden shadow-sm">
        <div className="absolute top-0 right-0 w-72 h-72 bg-[#F38F24]/5 rounded-full blur-[100px] pointer-events-none" />
        
        <div className="max-w-6xl mx-auto relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <button 
              onClick={() => navigate("/")}
              className="inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white mb-3 transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-[#F38F24]" />
              Back to Home
            </button>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight">
              Legal & Policies
            </h1>
          </div>
          <div className="text-xs text-gray-400 uppercase tracking-widest font-semibold">
            Unified Ecosystem Compliance
          </div>
        </div>
      </div>

      {/* Main Split Layout */}
      <div className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 flex flex-col md:flex-row gap-8">
        
        {/* Sidebar tabs navigation */}
        <div className="w-full md:w-64 shrink-0 flex flex-col gap-2.5">
          <h3 className="text-xs font-bold text-slate-400 tracking-wider uppercase mb-1 px-3">
            Documents
          </h3>
          <div className="flex flex-row md:flex-col gap-2 overflow-x-auto pb-2 md:pb-0 scrollbar-none">
            {menuItems.map((item) => {
              const Icon = item.icon
              const isActive = activeTab === item.id

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id)
                    navigate(`?tab=${item.id}${role ? `&role=${role}` : ''}`, { replace: true })
                  }}
                  className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all whitespace-nowrap shrink-0 ${
                    isActive
                      ? "bg-white border-l-4 border-l-[#F38F24] text-[#F38F24] shadow-sm font-black"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-[#F38F24]' : 'text-slate-400'}`} />
                  {item.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Content Panel */}
        <div className="flex-1 bg-white rounded-3xl border border-slate-200 shadow-sm p-6 md:p-10">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-[#F38F24]" />
              <p className="mt-4 text-slate-500 font-medium">Loading document...</p>
            </div>
          ) : (
            <div>
              <div 
                className="prose prose-slate max-w-none
                  prose-headings:text-slate-900 prose-headings:font-black prose-headings:tracking-tight
                  prose-h1:text-2xl prose-h1:mb-6 prose-h1:pb-3 prose-h1:border-b prose-h1:border-slate-100
                  prose-h3:text-lg prose-h3:mt-6 prose-h3:mb-2
                  prose-p:text-slate-600 prose-p:text-sm prose-p:leading-relaxed prose-p:mb-4
                  prose-strong:text-slate-800
                  text-sm leading-relaxed text-slate-600
                  [&_h1]:text-2xl [&_h1]:font-black [&_h1]:text-slate-900 [&_h1]:mb-2 [&_h1]:pb-3 [&_h1]:border-b [&_h1]:border-slate-100
                  [&_h2]:text-xl [&_h2]:font-black [&_h2]:text-slate-900 [&_h2]:mt-8 [&_h2]:mb-2
                  [&_h3]:text-lg [&_h3]:font-black [&_h3]:text-slate-900 [&_h3]:mt-8 [&_h3]:mb-2
                  [&_p]:mb-3 [&_strong]:text-slate-800 [&_a]:text-[#F38F24] [&_a]:underline
                  [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-4 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-4 [&_li]:mb-1.5"
                dangerouslySetInnerHTML={{ __html: pageContent }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
