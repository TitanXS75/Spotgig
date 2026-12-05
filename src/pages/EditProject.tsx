import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, Save, Globe, Lock, Clock, Users, Coins, MapPin, 
  Trash2, X, Plus, AlertCircle, CheckCircle2, ShieldCheck, FileText, Check,
  Building2, Code2
} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAppStore } from '@/store/app-store';
import { getProjectWithRequirements, updateProject, deleteProject } from '@/lib/api/projects';
import { scanForSensitiveInfo } from '@/lib/mediator/sensitive-info-detector';
import { useToast } from '@/hooks/use-toast';
import type { 
  ProjectDifficulty, 
  CompensationType, 
  LocationPreference, 
  ProjectStatus 
} from '@/lib/db-types';
import { DeleteConfirmDialog } from '@/components/common/DeleteConfirmDialog';

const INDUSTRIES = [
  'Healthcare & Medicine',
  'Retail & Commerce',
  'Legal & Compliance',
  'Education & EdTech',
  'Finance & Accounting',
  'Real Estate & Construction',
  'Logistics & Supply Chain',
  'Hospitality & Food',
  'Manufacturing & Production',
  'Non-Profit & NGO',
  'Other Professional Service',
];

const PROJECT_TYPES = [
  'Web Application',
  'Mobile App (iOS/Android)',
  'AI / Machine Learning',
  'Automation / Scripting',
  'Data Analytics & Dashboard',
  'UI/UX Design & Prototyping',
  'E-Commerce Storefront',
  'Cloud / DevOps Setup',
  'Other Software Requirement',
];

const POPULAR_SKILLS = [
  'React', 'TypeScript', 'Node.js', 'Python', 'Next.js', 
  'PostgreSQL', 'Tailwind CSS', 'Flutter', 'React Native', 
  'FastAPI', 'UI/UX Design', 'MongoDB', 'Docker', 'Firebase'
];

const DURATIONS = [
  '1–2 Weeks',
  '2–4 Weeks',
  '1–2 Months',
  '2–3 Months',
  '3+ Months',
  'Ongoing Collaboration',
];

const EditProject = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAppStore();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['project-edit', id],
    queryFn: () => getProjectWithRequirements(id as string),
    enabled: !!id && !!user,
  });

  const [title, setTitle] = useState('');
  const [industry, setIndustry] = useState(INDUSTRIES[0]);
  const [projectType, setProjectType] = useState(PROJECT_TYPES[0]);
  const [locationType, setLocationType] = useState<LocationPreference>('remote');
  const [area, setArea] = useState('');
  const [duration, setDuration] = useState(DURATIONS[1]);
  const [teamSize, setTeamSize] = useState(1);
  const [compensationType, setCompensationType] = useState<CompensationType>('paid');
  const [compensationAmount, setCompensationAmount] = useState<string>('');
  const [status, setStatus] = useState<ProjectStatus>('published');

  const [difficulty, setDifficulty] = useState<ProjectDifficulty>('intermediate');
  const [requiredSkills, setRequiredSkills] = useState<string[]>([]);
  const [customSkill, setCustomSkill] = useState('');

  const [publicSummary, setPublicSummary] = useState('');
  const [detailedRequirements, setDetailedRequirements] = useState('');
  const [featureList, setFeatureList] = useState('');
  const [confidentialNotes, setConfidentialNotes] = useState('');

  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Live scan for sensitive info in public summary
  const leakCheck = useMemo(() => {
    return scanForSensitiveInfo(publicSummary);
  }, [publicSummary]);

  // Hydrate fields once data loads
  useEffect(() => {
    if (data?.project) {
      const p = data.project;
      const r = data.requirements;

      // Ensure caller is the owner
      if (user && p.owner_id !== user.id) {
        toast({ title: 'Unauthorized', description: 'You do not have permission to edit this project.', variant: 'destructive' });
        navigate('/my-projects');
        return;
      }

      setTitle(p.title);
      setIndustry(p.industry || INDUSTRIES[0]);
      setProjectType(p.project_type || PROJECT_TYPES[0]);
      setLocationType(p.location_type || 'remote');
      setArea(p.area || '');
      setDuration(p.duration || DURATIONS[1]);
      setTeamSize(p.team_size || 1);
      setCompensationType(p.compensation_type || 'paid');
      setCompensationAmount(p.compensation_amount ? p.compensation_amount.toString() : '');
      setStatus(p.status || 'published');
      setDifficulty(p.difficulty || 'intermediate');
      setRequiredSkills(p.required_skills || []);
      setPublicSummary(p.public_summary || '');

      if (r) {
        setDetailedRequirements(r.detailed_requirements || '');
        setFeatureList(r.feature_list || '');
        setConfidentialNotes(r.confidential_notes || '');
      }
    }
  }, [data, user, navigate, toast]);

  const addSkill = (skill: string) => {
    const trimmed = skill.trim();
    if (trimmed && !requiredSkills.includes(trimmed) && requiredSkills.length < 10) {
      setRequiredSkills([...requiredSkills, trimmed]);
    }
  };

  const removeSkill = (skill: string) => {
    setRequiredSkills(requiredSkills.filter(s => s !== skill));
  };

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!id) return;

      if (status === 'published') {
        const check = scanForSensitiveInfo(publicSummary);
        if (check.hasCriticalLeak) {
          throw new Error('Publication blocked by Mediator: Sensitive credentials detected in public summary. Move them to private requirements.');
        }
      }

      return updateProject(
        id,
        {
          title: title.trim(),
          category: projectType,
          industry,
          project_type: projectType,
          public_summary: publicSummary.trim(),
          required_skills: requiredSkills,
          difficulty,
          duration,
          team_size: teamSize,
          compensation_type: compensationType,
          compensation_amount: compensationType === 'paid' && compensationAmount ? parseFloat(compensationAmount) : null,
          location_type: locationType,
          area: locationType !== 'remote' ? area.trim() : null,
          status,
        },
        {
          detailed_requirements: detailedRequirements.trim(),
          feature_list: featureList.trim() || null,
          confidential_notes: confidentialNotes.trim() || null,
        }
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-projects'] });
      queryClient.invalidateQueries({ queryKey: ['project-edit', id] });
      toast({ title: 'Project Updated 🎉', description: 'Your changes have been successfully saved.' });
      navigate('/my-projects');
    },
    onError: (err: Error) => {
      toast({ title: 'Update failed', description: err.message, variant: 'destructive' });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!id) return;
      return deleteProject(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-projects'] });
      toast({ title: 'Project Deleted', description: 'The project has been permanently removed.' });
      navigate('/my-projects');
    },
    onError: (err: Error) => {
      toast({ title: 'Delete failed', description: err.message, variant: 'destructive' });
    }
  });

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!title.trim() || !publicSummary.trim() || !detailedRequirements.trim()) {
      toast({ 
        title: 'Missing required fields', 
        description: 'Title, public summary, and private requirements are required.', 
        variant: 'destructive' 
      });
      return;
    }
    updateMutation.mutate();
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center text-sm text-muted-foreground">
        <div className="w-10 h-10 border-3 border-primary/20 border-t-primary rounded-full animate-spin mb-4" />
        <p className="animate-pulse">Loading project details...</p>
      </div>
    );
  }

  if (error || !data?.project) {
    return (
      <div className="w-full max-w-md mx-auto py-20 px-4 text-center">
        <AlertCircle className="w-12 h-12 text-destructive mx-auto mb-3" />
        <h2 className="text-xl font-bold text-foreground">Project not found</h2>
        <p className="text-xs sm:text-sm text-muted-foreground mt-1 mb-6">
          This project may have been removed or you do not have permission to edit it.
        </p>
        <button
          onClick={() => navigate('/my-projects')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-semibold hover:bg-primary/90 transition shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" /> Back to My Projects
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-28 lg:pb-16 w-full">
      {/* Sticky Full-Width Top Bar */}
      <div className="border-b border-border/60 bg-card/80 backdrop-blur-xl sticky top-14 z-30 w-full">
        <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 md:px-8 xl:px-12 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/my-projects')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-muted text-xs sm:text-sm font-semibold text-muted-foreground hover:text-foreground transition shrink-0 shadow-sm"
            >
              <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Back to My Projects</span>
            </button>
            <div className="h-5 w-px bg-border/60 hidden sm:block shrink-0" />
            <div className="flex items-center gap-2 truncate">
              <h1 className="text-xs sm:text-base font-bold text-foreground truncate">
                Edit Project
              </h1>
              <span className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border shrink-0 ${
                status === 'published' 
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                  : status === 'draft'
                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                  : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
              }`}>
                {status}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-destructive/20 text-xs font-semibold text-destructive hover:bg-destructive/10 transition"
              title="Delete Project"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </button>
            
            <button
              type="button"
              onClick={() => handleSubmit()}
              disabled={updateMutation.isPending}
              className="hidden lg:inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-semibold hover:bg-primary/90 transition shadow-sm disabled:opacity-50"
            >
              {updateMutation.isPending ? (
                <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Full-Width Container */}
      <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 md:px-8 xl:px-12 pt-6 sm:pt-8">
        <form onSubmit={handleSubmit} className="w-full">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8 items-start">
            
            {/* Left / Main Column (Form Fields) */}
            <div className="lg:col-span-7 xl:col-span-8 space-y-6">

              {/* Mobile View: Prominent Project Visibility Status Card */}
              <div className="block lg:hidden p-4 sm:p-5 rounded-2xl border border-border bg-card shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xs sm:text-sm font-bold text-foreground">Project Visibility Status</h2>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Choose whether developers can currently discover this project in the marketplace feed.
                    </p>
                  </div>
                </div>

                {/* 3 Buttons Grid for Phone */}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {[
                    { id: 'published', label: 'Published', icon: Globe, desc: 'Live in feed' },
                    { id: 'draft', label: 'Draft', icon: Clock, desc: 'Private only' },
                    { id: 'completed', label: 'Completed', icon: CheckCircle2, desc: 'Archived' },
                  ].map((s) => {
                    const Icon = s.icon;
                    const isSelected = status === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setStatus(s.id as ProjectStatus)}
                        className={`flex flex-col items-center justify-center py-2.5 px-2 rounded-xl border text-center transition-all ${
                          isSelected
                            ? 'bg-primary text-primary-foreground border-primary shadow-sm ring-2 ring-primary/20'
                            : 'bg-background hover:bg-muted text-muted-foreground hover:text-foreground border-border'
                        }`}
                      >
                        <Icon className="w-4 h-4 mb-1" />
                        <span className="text-xs font-bold leading-tight">{s.label}</span>
                        <span className={`text-[10px] mt-0.5 leading-tight ${isSelected ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                          {s.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1. Basic Details Card */}
              <div className="p-5 sm:p-6 rounded-2xl border border-border bg-card shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-border/50 pb-3">
                  <h2 className="text-sm sm:text-base font-bold text-foreground flex items-center gap-2">
                    <FileText className="w-4 h-4 text-primary" />
                    <span>1. Project Information &amp; Logistics</span>
                  </h2>
                  <span className="text-xs text-muted-foreground font-medium">Public Details</span>
                </div>

                {/* Project Title */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>Project Title *</span>
                    <span className="text-[11px] text-muted-foreground">{title.length}/100</span>
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={100}
                    required
                    placeholder="e.g. AI-Powered Patient Intake & Scheduling Dashboard"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition"
                  />
                </div>

                {/* Industry & Project Type */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-primary" />
                      <span>Industry / Domain *</span>
                    </label>
                    <Select value={industry} onValueChange={(val) => setIndustry(val)}>
                      <SelectTrigger className="w-full h-11 px-3.5 rounded-xl border border-border bg-background text-xs sm:text-sm font-medium focus:ring-2 focus:ring-primary/20 shadow-xs">
                        <SelectValue placeholder="Select an industry / domain" />
                      </SelectTrigger>
                      <SelectContent className="max-h-72">
                        {INDUSTRIES.map(ind => (
                          <SelectItem key={ind} value={ind} className="text-xs sm:text-sm cursor-pointer py-2">
                            {ind}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Code2 className="w-3.5 h-3.5 text-primary" />
                      <span>Project Type *</span>
                    </label>
                    <Select value={projectType} onValueChange={(val) => setProjectType(val)}>
                      <SelectTrigger className="w-full h-11 px-3.5 rounded-xl border border-border bg-background text-xs sm:text-sm font-medium focus:ring-2 focus:ring-primary/20 shadow-xs">
                        <SelectValue placeholder="Select a project type" />
                      </SelectTrigger>
                      <SelectContent className="max-h-72">
                        {PROJECT_TYPES.map(pt => (
                          <SelectItem key={pt} value={pt} className="text-xs sm:text-sm cursor-pointer py-2">
                            {pt}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Work Mode, Duration, Team Size */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Work Mode</label>
                    <select
                      value={locationType}
                      onChange={(e) => setLocationType(e.target.value as LocationPreference)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition"
                    >
                      <option value="remote">Remote (Anywhere)</option>
                      <option value="hybrid">Hybrid</option>
                      <option value="on_site">On-site</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Expected Duration</label>
                    <select
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition"
                    >
                      {DURATIONS.map(d => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Team Size</label>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={teamSize}
                      onChange={(e) => setTeamSize(parseInt(e.target.value) || 1)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition"
                    />
                  </div>
                </div>

                {/* City/Area if Hybrid or On-Site */}
                {locationType !== 'remote' && (
                  <div className="space-y-1.5 pt-1">
                    <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-primary" />
                      <span>Location / City / Campus *</span>
                    </label>
                    <input
                      type="text"
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      placeholder="e.g. Bengaluru, Karnataka (Koramangala)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition"
                    />
                  </div>
                )}

                {/* Compensation Section */}
                <div className="pt-2 border-t border-border/50">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                        <Coins className="w-3.5 h-3.5 text-primary" />
                        <span>Compensation Type</span>
                      </label>
                      <select
                        value={compensationType}
                        onChange={(e) => setCompensationType(e.target.value as CompensationType)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition"
                      >
                        <option value="paid">Fixed Stipend / Project Fee (Paid)</option>
                        <option value="stipend">Performance Bonus / Stipend</option>
                        <option value="unpaid">Unpaid / Portfolio Experience</option>
                      </select>
                    </div>

                    {compensationType === 'paid' && (
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-foreground">
                          Compensation Amount (₹ INR)
                        </label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">₹</span>
                          <input
                            type="number"
                            min={0}
                            step={500}
                            value={compensationAmount}
                            onChange={(e) => setCompensationAmount(e.target.value)}
                            placeholder="e.g. 15000"
                            className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 2. Public Summary Card */}
              <div className="p-5 sm:p-6 rounded-2xl border border-border bg-card shadow-sm space-y-3.5">
                <div className="flex items-center justify-between border-b border-border/50 pb-3">
                  <h2 className="text-sm sm:text-base font-bold text-foreground flex items-center gap-2">
                    <Globe className="w-4 h-4 text-primary" />
                    <span>2. Public Summary</span>
                  </h2>
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                    Visible to all developers in feed
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Provide an overview of the challenge, goals, and business impact. Do NOT include proprietary keys, internal database credentials, or secret endpoints here.
                </p>

                <textarea
                  rows={4}
                  value={publicSummary}
                  onChange={(e) => setPublicSummary(e.target.value)}
                  required
                  placeholder="Describe the high-level scope, who this is for, and why students/developers will find it exciting to build..."
                  className="w-full p-3.5 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 leading-relaxed transition"
                />

                {/* Live Leak Warning if Mediator detects secret data */}
                {leakCheck.hasLeak && (
                  <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs space-y-1.5">
                    <div className="flex items-center gap-2 font-semibold">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>Mediator Alert: Sensitive credentials detected!</span>
                    </div>
                    <p className="text-[11px] opacity-90 pl-6">
                      {leakCheck.recommendation}
                    </p>
                  </div>
                )}
              </div>

              {/* 3. Protected Private Requirements Card */}
              <div className="p-5 sm:p-6 rounded-2xl border border-amber-500/30 bg-amber-500/[0.03] shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-amber-500/20 pb-3">
                  <h2 className="text-sm sm:text-base font-bold text-amber-500 flex items-center gap-2">
                    <Lock className="w-4 h-4" />
                    <span>3. Protected Private Requirements</span>
                  </h2>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 rounded-full">
                    Protected By NDA Access Control
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Only candidates whose pitch you accept will unlock this section. Put detailed workflows, user journeys, exact deliverables, and proprietary guidelines here.
                </p>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Detailed Requirements &amp; Business Rules *
                  </label>
                  <textarea
                    rows={5}
                    value={detailedRequirements}
                    onChange={(e) => setDetailedRequirements(e.target.value)}
                    required
                    placeholder="List the technical expectations, required endpoints, authentication rules, edge cases, and expected deliverable standards..."
                    className="w-full p-3.5 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 leading-relaxed transition"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Feature Checklist / Acceptance Criteria (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={featureList}
                    onChange={(e) => setFeatureList(e.target.value)}
                    placeholder="e.g.&#10;- User authentication with Supabase&#10;- Role-based dashboard&#10;- CSV export functionality"
                    className="w-full p-3.5 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 leading-relaxed transition"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Confidential Notes &amp; Access Credentials (Optional)
                  </label>
                  <input
                    type="text"
                    value={confidentialNotes}
                    onChange={(e) => setConfidentialNotes(e.target.value)}
                    placeholder="e.g. Staging credentials, Figma link, Jira board, Slack channel invite..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 transition"
                  />
                </div>
              </div>
            </div>

            {/* Right / Sidebar Column */}
            <div className="lg:col-span-5 xl:col-span-4 space-y-6 lg:sticky lg:top-28">

              {/* Desktop View: Project Visibility Status Card */}
              <div className="hidden lg:block p-5 sm:p-6 rounded-2xl border border-border bg-card shadow-sm space-y-4">
                <div>
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-foreground">Project Visibility Status</h2>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      status === 'published'
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : status === 'draft'
                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                    }`}>
                      {status}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Choose whether developers can currently discover this project in the marketplace feed.
                  </p>
                </div>

                {/* 3 Buttons: Published, Draft, Completed */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'published', label: 'Published', icon: Globe, desc: 'Live in feed' },
                    { id: 'draft', label: 'Draft', icon: Clock, desc: 'Private only' },
                    { id: 'completed', label: 'Completed', icon: CheckCircle2, desc: 'Archived' },
                  ].map((s) => {
                    const Icon = s.icon;
                    const isSelected = status === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setStatus(s.id as ProjectStatus)}
                        className={`flex flex-col items-center justify-center py-3 px-2 rounded-xl border text-center transition-all ${
                          isSelected
                            ? 'bg-primary text-primary-foreground border-primary shadow-sm ring-2 ring-primary/20'
                            : 'bg-background hover:bg-muted/60 text-muted-foreground hover:text-foreground border-border'
                        }`}
                      >
                        <Icon className="w-4 h-4 mb-1" />
                        <span className="text-xs font-bold leading-tight">{s.label}</span>
                        <span className={`text-[10px] mt-0.5 leading-tight ${isSelected ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                          {s.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="text-[11px] p-3 rounded-xl bg-muted/40 border border-border/60 text-muted-foreground leading-relaxed">
                  {status === 'published' && '🟢 Visible in discovery feed. Developers can find this project and send access requests.'}
                  {status === 'draft' && '🟡 Hidden from public searches. Only you can view or modify this project.'}
                  {status === 'completed' && '🔵 Marked as completed. Closed to new requests, saved in workspace archives.'}
                </div>
              </div>

              {/* Skills & Difficulty Card */}
              <div className="p-5 sm:p-6 rounded-2xl border border-border bg-card shadow-sm space-y-4">
                <h2 className="text-sm font-bold text-foreground border-b border-border/50 pb-2.5">
                  Difficulty &amp; Tech Stack
                </h2>

                {/* Difficulty Selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Difficulty Level</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['beginner', 'intermediate', 'advanced'] as ProjectDifficulty[]).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setDifficulty(diff)}
                        className={`py-2 px-2 rounded-xl border text-xs capitalize transition font-medium ${
                          difficulty === diff
                            ? 'border-primary bg-primary/10 text-primary font-bold shadow-sm'
                            : 'border-border bg-background text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {diff}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Required Skills */}
                <div className="space-y-2.5 pt-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>Required Skills ({requiredSkills.length}/10)</span>
                  </label>

                  <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-background border border-border min-h-[44px]">
                    {requiredSkills.length === 0 ? (
                      <span className="text-xs text-muted-foreground self-center px-1">No skills added yet</span>
                    ) : (
                      requiredSkills.map(skill => (
                        <span key={skill} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-medium">
                          {skill}
                          <button 
                            type="button" 
                            onClick={() => removeSkill(skill)}
                            className="hover:text-destructive transition"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))
                    )}
                  </div>

                  {/* Add Custom Skill Input */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customSkill}
                      onChange={(e) => setCustomSkill(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          addSkill(customSkill);
                          setCustomSkill('');
                        }
                      }}
                      placeholder="Type a skill and press Enter..."
                      className="flex-1 px-3 py-2 rounded-xl border border-border bg-background text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customSkill.trim()) {
                          addSkill(customSkill);
                          setCustomSkill('');
                        }
                      }}
                      className="px-3.5 py-2 rounded-xl bg-secondary hover:bg-secondary/80 text-secondary-foreground text-xs font-semibold transition"
                    >
                      Add
                    </button>
                  </div>

                  {/* Popular skills suggestions */}
                  <div className="space-y-1.5 pt-1">
                    <span className="text-[11px] text-muted-foreground">Quick add suggestions:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {POPULAR_SKILLS.filter(s => !requiredSkills.includes(s)).slice(0, 8).map(skill => (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => addSkill(skill)}
                          className="px-2 py-0.5 rounded-md border border-border/80 bg-background hover:bg-muted text-[11px] text-muted-foreground hover:text-foreground transition inline-flex items-center gap-1"
                        >
                          <Plus className="w-2.5 h-2.5" />
                          {skill}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Desktop Save Actions Card */}
              <div className="p-5 rounded-2xl border border-border bg-card shadow-sm space-y-3">
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-semibold hover:bg-primary/90 transition shadow-sm disabled:opacity-50"
                >
                  {updateMutation.isPending ? (
                    <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/my-projects')}
                    className="flex-1 py-2.5 px-3 rounded-xl border border-border text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground transition text-center"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteModal(true)}
                    className="py-2.5 px-3 rounded-xl border border-destructive/20 text-xs font-semibold text-destructive hover:bg-destructive/10 transition text-center"
                  >
                    Delete
                  </button>
                </div>
              </div>

            </div>
          </div>
        </form>
      </div>

      {/* Mobile Sticky Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-background/95 backdrop-blur-xl border-t border-border px-4 py-3 flex items-center justify-between gap-3 shadow-2xl lg:hidden">
        <button
          type="button"
          onClick={() => navigate('/my-projects')}
          className="flex-1 py-2.5 px-3 rounded-xl border border-border text-xs font-semibold text-muted-foreground hover:bg-muted transition text-center"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => handleSubmit()}
          disabled={updateMutation.isPending}
          className="flex-1 py-2.5 px-3 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          {updateMutation.isPending ? (
            <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
          ) : (
            <>
              <Save className="w-4 h-4" />
              <span>Save Changes</span>
            </>
          )}
        </button>
      </div>

      {/* Delete Confirmation Modal */}
      <DeleteConfirmDialog
        open={showDeleteModal}
        onOpenChange={setShowDeleteModal}
        title="Delete Project?"
        description={`Are you sure you want to permanently delete "${title || 'this project'}"? All associated confidential specifications, workspace items, and applicant requests will also be removed.`}
        actionLabel="Delete Permanently"
        onConfirm={() => deleteMutation.mutate()}
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
};

export default EditProject;
