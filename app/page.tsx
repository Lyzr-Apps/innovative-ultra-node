'use client'

import { useState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Checkbox } from '@/components/ui/checkbox'
import { Menu, Upload, FileText, BarChart3, Settings, Home, ChevronRight, Mail, CheckCircle, AlertCircle, Loader } from 'lucide-react'

// Types
interface Lead {
  id: string
  email: string
  firstName: string
  lastName: string
  company?: string
  title?: string
  industry?: string
  companySize?: string
  website?: string
  techStack?: string[]
  fundingStage?: string
  contactAccuracy?: number
  emailSubject?: string
  emailBody?: string
  selected?: boolean
}

interface Campaign {
  id: string
  name: string
  createdAt: string
  leadsCount: number
  sentCount: number
  openRate: number
  leads: Lead[]
  status: 'draft' | 'reviewing' | 'sent'
}

interface DeliveryResult {
  leadId: string
  email: string
  status: 'sent' | 'failed'
  timestamp?: string
  error?: string
}

type Page = 'home' | 'upload' | 'review' | 'campaigns' | 'campaign-detail' | 'settings'

// Main App
export default function HomePage() {
  const [currentPage, setCurrentPage] = useState<Page>('home')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleNavigate = (page: Page) => {
    setCurrentPage(page)
    setError(null)
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setProcessing(true)
    setError(null)

    try {
      const text = await file.text()
      const lines = text.trim().split('\n')

      if (lines.length < 2) {
        setError('CSV must contain at least a header row and one data row')
        setProcessing(false)
        return
      }

      const headers = lines[0].split(',').map(h => h.trim().toLowerCase())
      const requiredColumns = ['email']
      const missingColumns = requiredColumns.filter(col => !headers.includes(col))

      if (missingColumns.length > 0) {
        setError(`Missing required columns: ${missingColumns.join(', ')}. Required: email`)
        setProcessing(false)
        return
      }

      const leadsData: Lead[] = lines.slice(1).map((line, idx) => {
        const values = line.split(',').map(v => v.trim())
        const lead: Lead = {
          id: `lead_${Date.now()}_${idx}`,
          email: values[headers.indexOf('email')] || '',
          firstName: values[headers.indexOf('firstname')] || '',
          lastName: values[headers.indexOf('lastname')] || '',
          company: values[headers.indexOf('company')] || '',
          title: values[headers.indexOf('title')] || '',
        }
        return lead
      }).filter(lead => lead.email)

      if (leadsData.length === 0) {
        setError('No valid leads found with email addresses')
        setProcessing(false)
        return
      }

      await processLeadCampaign(leadsData)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process CSV')
      setProcessing(false)
    }
  }

  const processLeadCampaign = async (leads: Lead[]) => {
    try {
      const campaignId = `camp_${Date.now()}`

      // Call Lead Campaign Manager
      const response = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Orchestrate lead enrichment and personalization for these leads: ${JSON.stringify(leads)}`,
          agent_id: '6902a1b3cb70cd01d30782e4'
        })
      })

      const data = await response.json()

      if (!data.success) {
        throw new Error('Failed to process campaign')
      }

      const campaignData = data.response
      const enrichedLeads = campaignData.leads_data || []

      const newCampaign: Campaign = {
        id: campaignId,
        name: campaignData.campaign_name || `Campaign ${new Date().toLocaleDateString()}`,
        createdAt: new Date().toISOString(),
        leadsCount: enrichedLeads.length,
        sentCount: 0,
        openRate: 0,
        leads: enrichedLeads.map((l: any) => ({
          ...l,
          id: l.id || `lead_${Math.random()}`,
          selected: false
        })),
        status: 'reviewing'
      }

      setCampaigns(prev => [...prev, newCampaign])
      setSelectedCampaign(newCampaign)
      setCurrentPage('review')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Campaign processing failed')
    } finally {
      setProcessing(false)
    }
  }

  const updateLeadEmail = (leadId: string, subject: string, body: string) => {
    if (!selectedCampaign) return

    const updatedLeads = selectedCampaign.leads.map(lead =>
      lead.id === leadId ? { ...lead, emailSubject: subject, emailBody: body } : lead
    )

    const updatedCampaign = { ...selectedCampaign, leads: updatedLeads }
    setSelectedCampaign(updatedCampaign)
    setCampaigns(campaigns.map(c => c.id === selectedCampaign.id ? updatedCampaign : c))
  }

  const toggleLeadSelection = (leadId: string) => {
    if (!selectedCampaign) return

    const updatedLeads = selectedCampaign.leads.map(lead =>
      lead.id === leadId ? { ...lead, selected: !lead.selected } : lead
    )

    const updatedCampaign = { ...selectedCampaign, leads: updatedLeads }
    setSelectedCampaign(updatedCampaign)
    setCampaigns(campaigns.map(c => c.id === selectedCampaign.id ? updatedCampaign : c))
  }

  const approveAndSend = async () => {
    if (!selectedCampaign) return

    setProcessing(true)
    setError(null)

    try {
      const selectedLeads = selectedCampaign.leads.filter(l => l.selected)

      if (selectedLeads.length === 0) {
        setError('Please select at least one lead to send')
        setProcessing(false)
        return
      }

      // Call Email Delivery Agent
      const response = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Send these personalized emails: ${JSON.stringify(selectedLeads.map(l => ({
            email: l.email,
            subject: l.emailSubject,
            body: l.emailBody
          })))}`,
          agent_id: '6902a1cd0c12dba4cbb830ca'
        })
      })

      const data = await response.json()

      if (!data.success) {
        throw new Error('Failed to send emails')
      }

      const deliveryData = data.response
      const sentCount = selectedLeads.length

      const updatedCampaign: Campaign = {
        ...selectedCampaign,
        sentCount,
        status: 'sent',
        leads: selectedCampaign.leads.map(l => ({ ...l, selected: false }))
      }

      setCampaigns(campaigns.map(c => c.id === selectedCampaign.id ? updatedCampaign : c))
      setSelectedCampaign(updatedCampaign)
      setCurrentPage('campaigns')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email delivery failed')
    } finally {
      setProcessing(false)
    }
  }

  const renderContent = () => {
    switch (currentPage) {
      case 'home':
        return <HomePage_Content onNavigate={handleNavigate} campaignsCount={campaigns.length} />

      case 'upload':
        return (
          <UploadPage
            fileInputRef={fileInputRef}
            onFileChange={handleFileUpload}
            processing={processing}
            error={error}
            onDismissError={() => setError(null)}
          />
        )

      case 'review':
        return selectedCampaign ? (
          <ReviewPage
            campaign={selectedCampaign}
            onUpdateEmail={updateLeadEmail}
            onToggleSelection={toggleLeadSelection}
            onApprove={approveAndSend}
            processing={processing}
            error={error}
            onDismissError={() => setError(null)}
          />
        ) : null

      case 'campaigns':
        return (
          <CampaignsPage
            campaigns={campaigns}
            onSelectCampaign={(campaign) => {
              setSelectedCampaign(campaign)
              setCurrentPage('campaign-detail')
            }}
          />
        )

      case 'campaign-detail':
        return selectedCampaign ? (
          <CampaignDetailPage
            campaign={selectedCampaign}
            onBack={() => setCurrentPage('campaigns')}
          />
        ) : null

      case 'settings':
        return <SettingsPage />

      default:
        return null
    }
  }

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <div className={`${sidebarOpen ? 'w-64' : 'w-20'} bg-blue-900 text-white transition-all duration-300 flex flex-col`}>
        <div className="p-4 border-b border-blue-800">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 hover:bg-blue-800 rounded transition"
          >
            <Menu size={24} />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          <NavItem
            icon={<Home size={20} />}
            label="Home"
            isOpen={sidebarOpen}
            active={currentPage === 'home'}
            onClick={() => handleNavigate('home')}
          />
          <NavItem
            icon={<Upload size={20} />}
            label="New Campaign"
            isOpen={sidebarOpen}
            active={currentPage === 'upload'}
            onClick={() => handleNavigate('upload')}
          />
          <NavItem
            icon={<FileText size={20} />}
            label="Campaigns"
            isOpen={sidebarOpen}
            active={currentPage === 'campaigns'}
            onClick={() => handleNavigate('campaigns')}
          />
          <NavItem
            icon={<BarChart3 size={20} />}
            label="Analytics"
            isOpen={sidebarOpen}
            active={currentPage === 'campaigns'}
            onClick={() => handleNavigate('campaigns')}
          />
          <NavItem
            icon={<Settings size={20} />}
            label="Settings"
            isOpen={sidebarOpen}
            active={currentPage === 'settings'}
            onClick={() => handleNavigate('settings')}
          />
        </nav>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-white border-b border-gray-200 px-8 py-4 shadow-sm">
          <h1 className="text-2xl font-bold text-gray-900">SDR Campaign Manager</h1>
          <p className="text-sm text-gray-600">Email personalization and delivery platform</p>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-auto p-8">
          {renderContent()}
        </div>
      </div>
    </div>
  )
}

// Navigation Item Component
function NavItem({
  icon,
  label,
  isOpen,
  active,
  onClick
}: {
  icon: React.ReactNode
  label: string
  isOpen: boolean
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-2 rounded transition ${
        active
          ? 'bg-blue-700 text-white'
          : 'text-blue-100 hover:bg-blue-800'
      }`}
    >
      {icon}
      {isOpen && <span className="text-sm">{label}</span>}
    </button>
  )
}

// Home Page
function HomePage_Content({
  onNavigate,
  campaignsCount
}: {
  onNavigate: (page: Page) => void
  campaignsCount: number
}) {
  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>Welcome to SDR Campaign Manager</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-gray-700">
            Launch personalized email campaigns powered by AI enrichment and generation.
          </p>
          <div className="grid grid-cols-2 gap-4 mt-6">
            <Button
              onClick={() => onNavigate('upload')}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Upload className="mr-2" size={20} />
              Start New Campaign
            </Button>
            <Button
              onClick={() => onNavigate('campaigns')}
              variant="outline"
            >
              <FileText className="mr-2" size={20} />
              View Campaigns ({campaignsCount})
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-3 gap-4">
        <StatsCard title="Total Campaigns" value={campaignsCount} />
        <StatsCard title="Emails Sent" value="0" />
        <StatsCard title="Avg Open Rate" value="0%" />
      </div>
    </div>
  )
}

// Stats Card Component
function StatsCard({ title, value }: { title: string; value: string | number }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-sm text-gray-600">{title}</p>
        <p className="text-3xl font-bold text-gray-900 mt-2">{value}</p>
      </CardContent>
    </Card>
  )
}

// Upload Page
function UploadPage({
  fileInputRef,
  onFileChange,
  processing,
  error,
  onDismissError
}: {
  fileInputRef: React.RefObject<HTMLInputElement>
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  processing: boolean
  error: string | null
  onDismissError: () => void
}) {
  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="text-red-600 mt-0.5 flex-shrink-0" size={20} />
          <div className="flex-1">
            <p className="font-medium text-red-900">{error}</p>
          </div>
          <button
            onClick={onDismissError}
            className="text-red-600 hover:text-red-900"
          >
            ×
          </button>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Upload Leads CSV</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-12 text-center hover:border-blue-400 transition cursor-pointer"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="mx-auto mb-4 text-gray-400" size={32} />
            <p className="font-medium text-gray-700 mb-1">Drop your CSV here or click to browse</p>
            <p className="text-sm text-gray-500">
              Required columns: email
            </p>
            <p className="text-sm text-gray-500 mt-2">
              Optional columns: firstName, lastName, company, title
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            onChange={onFileChange}
            className="hidden"
          />

          <Button
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white"
            disabled={processing}
          >
            {processing ? (
              <>
                <Loader className="mr-2 animate-spin" size={20} />
                Processing...
              </>
            ) : (
              <>
                <Upload className="mr-2" size={20} />
                Select CSV File
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">What happens next?</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-gray-600">
          <div className="flex gap-3">
            <div className="font-bold text-blue-600 flex-shrink-0">1.</div>
            <p>Lead Enrichment Agent enriches profiles with company size, industry, tech stack</p>
          </div>
          <div className="flex gap-3">
            <div className="font-bold text-blue-600 flex-shrink-0">2.</div>
            <p>Email Personalization Agent generates tailored subject lines and bodies</p>
          </div>
          <div className="flex gap-3">
            <div className="font-bold text-blue-600 flex-shrink-0">3.</div>
            <p>Review and edit emails before approval</p>
          </div>
          <div className="flex gap-3">
            <div className="font-bold text-blue-600 flex-shrink-0">4.</div>
            <p>Email Delivery Agent sends via Gmail with tracking</p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// Review Page
function ReviewPage({
  campaign,
  onUpdateEmail,
  onToggleSelection,
  onApprove,
  processing,
  error,
  onDismissError
}: {
  campaign: Campaign
  onUpdateEmail: (leadId: string, subject: string, body: string) => void
  onToggleSelection: (leadId: string) => void
  onApprove: () => void
  processing: boolean
  error: string | null
  onDismissError: () => void
}) {
  const [editingLeadId, setEditingLeadId] = useState<string | null>(null)
  const [editSubject, setEditSubject] = useState('')
  const [editBody, setEditBody] = useState('')

  const selectedCount = campaign.leads.filter(l => l.selected).length

  const startEdit = (lead: Lead) => {
    setEditingLeadId(lead.id)
    setEditSubject(lead.emailSubject || '')
    setEditBody(lead.emailBody || '')
  }

  const saveEdit = () => {
    if (editingLeadId) {
      onUpdateEmail(editingLeadId, editSubject, editBody)
      setEditingLeadId(null)
    }
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="text-red-600 mt-0.5 flex-shrink-0" size={20} />
          <div className="flex-1">
            <p className="font-medium text-red-900">{error}</p>
          </div>
          <button onClick={onDismissError} className="text-red-600 hover:text-red-900">×</button>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>{campaign.name}</CardTitle>
              <p className="text-sm text-gray-600 mt-1">Review and approve personalized emails</p>
            </div>
            <Badge className="bg-blue-600">
              {selectedCount} / {campaign.leads.length} selected
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer">
              <Checkbox
                checked={campaign.leads.every(l => l.selected)}
                onCheckedChange={() => {
                  const allSelected = campaign.leads.every(l => l.selected)
                  campaign.leads.forEach(l => {
                    if (allSelected !== l.selected) {
                      onToggleSelection(l.id)
                    }
                  })
                }}
              />
              <span className="text-sm font-medium">Select All</span>
            </label>
            <Button
              onClick={onApprove}
              disabled={selectedCount === 0 || processing}
              className="bg-green-600 hover:bg-green-700 text-white"
            >
              {processing ? (
                <>
                  <Loader className="mr-2 animate-spin" size={20} />
                  Sending...
                </>
              ) : (
                <>
                  <CheckCircle className="mr-2" size={20} />
                  Approve & Send ({selectedCount})
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {campaign.leads.map(lead => (
          <LeadCard
            key={lead.id}
            lead={lead}
            onToggleSelection={() => onToggleSelection(lead.id)}
            onEdit={() => startEdit(lead)}
          />
        ))}
      </div>

      {/* Edit Dialog */}
      <Dialog open={editingLeadId !== null} onOpenChange={() => setEditingLeadId(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Email</DialogTitle>
            <DialogDescription>
              Customize the subject line and body for this lead
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-gray-900">Subject Line</label>
              <Input
                value={editSubject}
                onChange={(e) => setEditSubject(e.target.value)}
                placeholder="Enter subject line..."
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-900">Email Body</label>
              <Textarea
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                placeholder="Enter email body..."
                rows={8}
                className="mt-1"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setEditingLeadId(null)}>Cancel</Button>
              <Button onClick={saveEdit} className="bg-blue-600 hover:bg-blue-700 text-white">
                Save Changes
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// Lead Card Component
function LeadCard({
  lead,
  onToggleSelection,
  onEdit
}: {
  lead: Lead
  onToggleSelection: () => void
  onEdit: () => void
}) {
  return (
    <Card className="hover:shadow-md transition">
      <CardContent className="pt-6">
        <div className="flex items-start gap-4">
          <Checkbox
            checked={lead.selected || false}
            onCheckedChange={onToggleSelection}
            className="mt-1"
          />
          <div className="flex-1">
            <div className="flex items-center justify-between mb-2">
              <p className="font-medium text-gray-900">
                {lead.firstName} {lead.lastName}
              </p>
              <Badge variant="outline">{lead.company}</Badge>
            </div>
            <p className="text-sm text-gray-600 mb-3">{lead.email}</p>
            {lead.title && (
              <p className="text-sm text-gray-500 mb-3">
                <span className="font-medium">{lead.title}</span> at {lead.company}
              </p>
            )}
            {lead.contactAccuracy && (
              <div className="mb-3">
                <Badge className={lead.contactAccuracy > 0.8 ? 'bg-green-100 text-green-900' : 'bg-yellow-100 text-yellow-900'}>
                  Accuracy: {Math.round(lead.contactAccuracy * 100)}%
                </Badge>
              </div>
            )}
            <div className="bg-gray-50 rounded p-3 mb-3">
              <p className="text-sm font-medium text-gray-900 mb-1">Subject: {lead.emailSubject || 'Not generated'}</p>
              <p className="text-sm text-gray-600 line-clamp-2">{lead.emailBody || 'Email body pending...'}</p>
            </div>
            <Button
              onClick={onEdit}
              size="sm"
              variant="outline"
            >
              Edit Email
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

// Campaigns Page
function CampaignsPage({
  campaigns,
  onSelectCampaign
}: {
  campaigns: Campaign[]
  onSelectCampaign: (campaign: Campaign) => void
}) {
  if (campaigns.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <FileText className="mx-auto text-gray-400 mb-4" size={32} />
          <p className="text-gray-600">No campaigns yet. Start by uploading a CSV file.</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {campaigns.map(campaign => (
        <Card
          key={campaign.id}
          className="hover:shadow-md transition cursor-pointer"
          onClick={() => onSelectCampaign(campaign)}
        >
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <p className="font-medium text-gray-900 text-lg">{campaign.name}</p>
                <div className="flex items-center gap-4 mt-2 text-sm text-gray-600">
                  <span>{campaign.leadsCount} leads</span>
                  <span>{campaign.sentCount} sent</span>
                  <span>Open rate: {campaign.openRate}%</span>
                  <Badge className={
                    campaign.status === 'sent'
                      ? 'bg-green-100 text-green-900'
                      : campaign.status === 'reviewing'
                      ? 'bg-blue-100 text-blue-900'
                      : 'bg-gray-100 text-gray-900'
                  }>
                    {campaign.status.charAt(0).toUpperCase() + campaign.status.slice(1)}
                  </Badge>
                </div>
              </div>
              <ChevronRight className="text-gray-400" size={24} />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

// Campaign Detail Page
function CampaignDetailPage({
  campaign,
  onBack
}: {
  campaign: Campaign
  onBack: () => void
}) {
  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <Button
        onClick={onBack}
        variant="outline"
        className="mb-4"
      >
        Back to Campaigns
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>{campaign.name}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-4 gap-4">
            <div>
              <p className="text-sm text-gray-600">Total Leads</p>
              <p className="text-2xl font-bold text-gray-900">{campaign.leadsCount}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Emails Sent</p>
              <p className="text-2xl font-bold text-gray-900">{campaign.sentCount}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Open Rate</p>
              <p className="text-2xl font-bold text-gray-900">{campaign.openRate}%</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Status</p>
              <Badge className="mt-1 bg-blue-100 text-blue-900">
                {campaign.status.charAt(0).toUpperCase() + campaign.status.slice(1)}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Lead Details</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {campaign.leads.map(lead => (
              <div key={lead.id} className="border rounded-lg p-4 hover:bg-gray-50 transition">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-medium text-gray-900">{lead.firstName} {lead.lastName}</p>
                    <p className="text-sm text-gray-600">{lead.email}</p>
                    {lead.company && (
                      <p className="text-sm text-gray-600 mt-1">{lead.title} at {lead.company}</p>
                    )}
                  </div>
                  <div className="text-right">
                    {lead.contactAccuracy && (
                      <Badge className={lead.contactAccuracy > 0.8 ? 'bg-green-100 text-green-900' : 'bg-yellow-100 text-yellow-900'}>
                        {Math.round(lead.contactAccuracy * 100)}% match
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// Settings Page
function SettingsPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Settings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-900">Gmail Account</label>
            <p className="text-sm text-gray-600 mt-1">Connected via OAuth</p>
            <Badge className="mt-2 bg-green-100 text-green-900">Connected</Badge>
          </div>
          <div className="border-t pt-4">
            <label className="text-sm font-medium text-gray-900">Default Email Signature</label>
            <Textarea
              placeholder="Add your email signature..."
              rows={4}
              className="mt-2"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">API Configuration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-gray-600">
          <div>
            <p className="font-medium text-gray-900">Lead Enrichment Agent</p>
            <p className="text-xs text-gray-500">ID: 6902a15ee26dd0e03684e2a0</p>
          </div>
          <div>
            <p className="font-medium text-gray-900">Email Personalization Agent</p>
            <p className="text-xs text-gray-500">ID: 6902a173cb70cd01d30782e0</p>
          </div>
          <div>
            <p className="font-medium text-gray-900">Lead Campaign Manager</p>
            <p className="text-xs text-gray-500">ID: 6902a1b3cb70cd01d30782e4</p>
          </div>
          <div>
            <p className="font-medium text-gray-900">Email Delivery Agent</p>
            <p className="text-xs text-gray-500">ID: 6902a1cd0c12dba4cbb830ca</p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
