import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { fmtDateTime } from '../lib/format';
import Modal from './Modal';
import {
  Archive,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  History,
  Inbox,
  LayoutGrid,
  Lightbulb,
  List,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';

type Kind = 'mejora' | 'error' | 'funcion';
type IdeaStatus = 'borrador' | 'aprobada' | 'rechazada';
type TrackingStatus = 'planificada' | 'en_desarrollo' | 'backlog' | 'hecha';
type Priority = 'alta' | 'media' | 'baja';
type TabId = 'propuestas' | 'roadmap' | 'backlog' | 'releases';
type SortMode = 'prioridad' | 'recientes' | 'antiguas';

const OWNER_EMAIL = 'ftapia@multiconsultores.com';
const GITHUB_RELEASES_URL = 'https://github.com/FrankTapia/OneOS/releases';

interface Idea {
  id: string;
  title: string;
  problem: string;
  proposal: string;
  module: string;
  kind: Kind;
  priority: Priority;
  status: IdeaStatus;
  roadmap_status: TrackingStatus | null;
  rejection_reason: string | null;
  author_id: string | null;
  author_email: string;
  created_at: string;
  reviewed_at: string | null;
}

const KIND_LABELS: Record<Kind, string> = {
  mejora: 'Mejora',
  error: 'Error',
  funcion: 'Nueva función',
};

const STATUS_LABELS: Record<IdeaStatus, string> = {
  borrador: 'En revisión',
  aprobada: 'Aprobada',
  rechazada: 'Descartada',
};

const STATUS_COLOR: Record<IdeaStatus, string> = {
  borrador: 'text-amber-700',
  aprobada: 'text-emerald-700',
  rechazada: 'text-slate-500',
};

const TRACKING_LABELS: Record<TrackingStatus, string> = {
  planificada: 'Planificada',
  en_desarrollo: 'En desarrollo',
  backlog: 'Backlog',
  hecha: 'Implementada',
};

const TRACKING_ACCENT: Record<TrackingStatus, string> = {
  planificada: 'border-sky-300 text-sky-800',
  en_desarrollo: 'border-amber-300 text-amber-800',
  backlog: 'border-slate-300 text-slate-700',
  hecha: 'border-emerald-300 text-emerald-800',
};

const PRIORITY_LABELS: Record<Priority, string> = {
  alta: 'Alta',
  media: 'Media',
  baja: 'Baja',
};

const PRIORITY_RANK: Record<Priority, number> = {
  alta: 0,
  media: 1,
  baja: 2,
};

const PRIORITY_BAR: Record<Priority, string> = {
  alta: 'bg-rose-500',
  media: 'bg-amber-400',
  baja: 'bg-slate-300',
};

const PRIORITY_TEXT: Record<Priority, string> = {
  alta: 'text-rose-700',
  media: 'text-amber-700',
  baja: 'text-slate-500',
};

function normalizeTracking(val: string | null | undefined): TrackingStatus | null {
  if (!val) return null;
  if (val === 'por_iniciar' || val === 'planificada') return 'planificada';
  if (val === 'en_progreso' || val === 'en_desarrollo') return 'en_desarrollo';
  if (val === 'futuro' || val === 'en_espera' || val === 'backlog') return 'backlog';
  if (val === 'implementada' || val === 'hecha') return 'hecha';
  return 'planificada';
}

function normalizePriority(val: string | null | undefined): Priority {
  if (val === 'alta' || val === 'media' || val === 'baja') return val;
  return 'media';
}

function formatMonthYear(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  const raw = date.toLocaleDateString('es-NI', {
    month: 'long',
    year: 'numeric',
  });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function sortIdeas(list: Idea[], mode: SortMode): Idea[] {
  const copy = [...list];
  copy.sort((a, b) => {
    if (mode === 'prioridad') {
      const prDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (prDiff !== 0) return prDiff;
    }
    const ta = new Date(a.created_at).getTime();
    const tb = new Date(b.created_at).getTime();
    return mode === 'antiguas' ? ta - tb : tb - ta;
  });
  return copy;
}

function formatDbError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('priority') && (lower.includes('column') || lower.includes('schema cache'))) {
    return `Tu base de datos en Supabase aún no tiene la columna "priority". Ejecuta el SQL de actualización en Supabase. (${message})`;
  }
  if (lower.includes('ideas_roadmap_coherente') || (lower.includes('check constraint') && lower.includes('roadmap'))) {
    return `Tu base de datos en Supabase aún bloquea este estado de seguimiento por una restricción. Ejecuta el SQL actualizado en Supabase. (${message})`;
  }
  return message;
}

interface IdeasProps {
  isAdmin: boolean;
  userId: string;
  userEmail: string;
  openNewToken?: number;
}

export default function Ideas({
  userId,
  userEmail,
  openNewToken,
}: IdeasProps) {
  const isOwner = userEmail.trim().toLowerCase() === OWNER_EMAIL;

  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [schemaWarning, setSchemaWarning] = useState<string | null>(null);

  const [tab, setTab] = useState<TabId>('roadmap');
  const [roadmapLayout, setRoadmapLayout] = useState<'lista' | 'columnas'>('lista');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedIdeaId, setCopiedIdeaId] = useState<string | null>(null);

  // Filtros compartidos / por pestaña
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todas' | IdeaStatus>('todas');
  const [roadmapStageFilter, setRoadmapStageFilter] = useState<'activas' | 'planificada' | 'en_desarrollo'>('activas');
  const [kindFilter, setKindFilter] = useState<'todos' | Kind>('todos');
  const [priorityFilter, setPriorityFilter] = useState<'todas' | Priority>('todas');
  const [onlyMine, setOnlyMine] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('prioridad');

  // Modal crear / editar
  const [formOpen, setFormOpen] = useState(false);
  const [editingIdea, setEditingIdea] = useState<Idea | null>(null);
  const [fTitle, setFTitle] = useState('');
  const [fKind, setFKind] = useState<Kind>('mejora');
  const [fPriority, setFPriority] = useState<Priority>('media');
  const [fProblem, setFProblem] = useState('');
  const [fProposal, setFProposal] = useState('');
  const [saving, setSaving] = useState(false);

  // Modal aprobar (con prioridad y destino Roadmap vs Backlog)
  const [approving, setApproving] = useState<Idea | null>(null);
  const [approvePriority, setApprovePriority] = useState<Priority>('media');
  const [approveDest, setApproveDest] = useState<'planificada' | 'backlog'>('planificada');

  // Modal descartar
  const [rejecting, setRejecting] = useState<Idea | null>(null);
  const [reason, setReason] = useState('');

  const [refreshing, setRefreshing] = useState(false);

  async function loadIdeas(isManual = false) {
    if (isManual) {
      setRefreshing(true);
      setErrorMsg(null);
    }

    const { data, error } = await supabase
      .from('ideas')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMsg(formatDbError(error.message));
    } else {
      const normalized = ((data || []) as any[]).map((row) => ({
        ...row,
        priority: normalizePriority(row.priority),
        roadmap_status: normalizeTracking(row.roadmap_status),
      })) as Idea[];
      setIdeas(normalized);
    }

    setLoading(false);
    setRefreshing(false);
  }

  useEffect(() => {
    loadIdeas();
  }, []);

  useEffect(() => {
    if (openNewToken) {
      openForm();
    }
  }, [openNewToken]);

  function openForm(idea?: Idea) {
    setErrorMsg(null);
    setEditingIdea(idea || null);
    setFTitle(idea?.title || '');
    setFKind(idea?.kind || 'mejora');
    setFPriority(idea?.priority || 'media');
    setFProblem(idea?.problem || '');
    setFProposal(idea?.proposal || '');
    setFormOpen(true);
  }

  const canEditIdea = (idea: Idea) =>
    isOwner || (idea.author_id === userId && idea.status === 'borrador');

  async function saveIdea(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const basePayload: Record<string, any> = {
      title: fTitle.trim(),
      module: editingIdea?.module || 'general',
      kind: fKind,
      problem: fProblem.trim(),
      proposal: fProposal.trim(),
    };

    if (isOwner) {
      basePayload.priority = fPriority;
    }

    setSaving(true);

    if (editingIdea) {
      let { data, error } = await supabase
        .from('ideas')
        .update(basePayload)
        .eq('id', editingIdea.id)
        .select('id');

      if (error && error.message?.toLowerCase().includes('priority')) {
        delete basePayload.priority;
        const retry = await supabase
          .from('ideas')
          .update(basePayload)
          .eq('id', editingIdea.id)
          .select('id');
        data = retry.data;
        error = retry.error;
        if (!error) {
          setSchemaWarning(
            'Los cambios se guardaron, pero falta aplicar la migración SQL en Supabase para persistir la prioridad y el Backlog.'
          );
        }
      }

      setSaving(false);

      if (error) return setErrorMsg(formatDbError(error.message));
      if (!data || data.length === 0) {
        return setErrorMsg('No tienes permiso para editar esta propuesta.');
      }
    } else {
      const { error } = await supabase.from('ideas').insert(basePayload);
      setSaving(false);
      if (error) return setErrorMsg(formatDbError(error.message));
      setTab('propuestas');
    }

    setFormOpen(false);
    setEditingIdea(null);
    await loadIdeas();
  }

  async function updateIdea(id: string, changes: Record<string, any>) {
    if (!isOwner) {
      setErrorMsg('Solo el propietario del producto puede aprobar o cambiar estados.');
      return false;
    }
    setErrorMsg(null);

    let { data, error } = await supabase
      .from('ideas')
      .update(changes)
      .eq('id', id)
      .select('id');

    if (
      error &&
      changes.priority !== undefined &&
      error.message?.toLowerCase().includes('priority')
    ) {
      const fallbackChanges = { ...changes };
      delete fallbackChanges.priority;
      const retry = await supabase
        .from('ideas')
        .update(fallbackChanges)
        .eq('id', id)
        .select('id');
      data = retry.data;
      error = retry.error;
      if (!error) {
        setSchemaWarning(
          'El estado se actualizó, pero falta aplicar la migración SQL en Supabase para guardar la prioridad.'
        );
      }
    }

    if (error) {
      setErrorMsg(formatDbError(error.message));
      return false;
    }

    if (!data || data.length === 0) {
      setErrorMsg('No tienes permiso para modificar esta propuesta.');
      return false;
    }

    await loadIdeas();
    return true;
  }

  function openApproveModal(idea: Idea) {
    setErrorMsg(null);
    setApproving(idea);
    setApprovePriority(idea.priority || 'media');
    setApproveDest('planificada');
  }

  async function confirmApprove(e: FormEvent) {
    e.preventDefault();
    if (!approving) return;

    const ok = await updateIdea(approving.id, {
      status: 'aprobada',
      roadmap_status: approveDest,
      priority: approvePriority,
      rejection_reason: null,
      reviewed_at: new Date().toISOString(),
    });

    if (ok) {
      setApproving(null);
    }
  }

  async function confirmReject(e: FormEvent) {
    e.preventDefault();
    if (!rejecting) return;

    const ok = await updateIdea(rejecting.id, {
      status: 'rechazada',
      roadmap_status: null,
      rejection_reason: reason.trim(),
      reviewed_at: new Date().toISOString(),
    });

    if (ok) {
      setRejecting(null);
      setReason('');
    }
  }

  const reopen = (idea: Idea) =>
    updateIdea(idea.id, {
      status: 'borrador',
      roadmap_status: null,
      rejection_reason: null,
    });

  const moveStatus = (idea: Idea, next: TrackingStatus) =>
    updateIdea(idea.id, {
      status: 'aprobada',
      roadmap_status: next,
      reviewed_at: next === 'hecha' ? new Date().toISOString() : idea.reviewed_at || new Date().toISOString(),
    });

  const changePriority = (idea: Idea, next: Priority) =>
    updateIdea(idea.id, { priority: next });

  function ideaCopyText(idea: Idea): string {
    return [
      `Título: ${idea.title}`,
      `Problema: ${idea.problem}`,
      `Solución: ${idea.proposal}`,
    ].join('\n');
  }

  async function copyIdea(idea: Idea) {
    try {
      await navigator.clipboard.writeText(ideaCopyText(idea));
      setCopiedIdeaId(idea.id);
      window.setTimeout(() => {
        setCopiedIdeaId((current) => (current === idea.id ? null : current));
      }, 1800);
    } catch {
      setErrorMsg('No se pudo copiar al portapapeles.');
    }
  }

  // Estadísticas / KPIs
  const stats = useMemo(() => {
    const pending = ideas.filter((i) => i.status === 'borrador').length;
    const planned = ideas.filter(
      (i) => i.status === 'aprobada' && i.roadmap_status === 'planificada'
    ).length;
    const inDev = ideas.filter(
      (i) => i.status === 'aprobada' && i.roadmap_status === 'en_desarrollo'
    ).length;
    const backlog = ideas.filter(
      (i) => i.status === 'aprobada' && i.roadmap_status === 'backlog'
    ).length;
    const done = ideas.filter(
      (i) => i.status === 'aprobada' && i.roadmap_status === 'hecha'
    ).length;
    const approvedTotal = planned + inDev + backlog + done;
    const completionPct = approvedTotal > 0 ? Math.round((done / approvedTotal) * 100) : 0;

    return {
      pending,
      planned,
      inDev,
      active: planned + inDev,
      backlog,
      done,
      approvedTotal,
      completionPct,
    };
  }, [ideas]);

  // Filtro común reutilizable
  function matchesCommon(idea: Idea): boolean {
    if (kindFilter !== 'todos' && idea.kind !== kindFilter) return false;
    if (priorityFilter !== 'todas' && idea.priority !== priorityFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${idea.title} ${idea.problem} ${idea.proposal} ${idea.author_email}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  const proposalsList = useMemo(() => {
    const items = ideas.filter(
      (i) =>
        matchesCommon(i) &&
        (statusFilter === 'todas' || i.status === statusFilter) &&
        (!onlyMine || i.author_id === userId)
    );
    return sortIdeas(items, sortMode);
  }, [ideas, statusFilter, onlyMine, userId, kindFilter, priorityFilter, search, sortMode]);

  const roadmapList = useMemo(() => {
    const items = ideas.filter(
      (i) =>
        i.status === 'aprobada' &&
        (i.roadmap_status === 'planificada' || i.roadmap_status === 'en_desarrollo') &&
        (roadmapStageFilter === 'activas' || i.roadmap_status === roadmapStageFilter) &&
        matchesCommon(i)
    );
    return sortIdeas(items, sortMode);
  }, [ideas, roadmapStageFilter, kindFilter, priorityFilter, search, sortMode]);

  const backlogList = useMemo(() => {
    const items = ideas.filter(
      (i) => i.status === 'aprobada' && i.roadmap_status === 'backlog' && matchesCommon(i)
    );
    return sortIdeas(items, sortMode);
  }, [ideas, kindFilter, priorityFilter, search, sortMode]);

  const releasesList = useMemo(() => {
    const items = ideas.filter(
      (i) => i.status === 'aprobada' && i.roadmap_status === 'hecha' && matchesCommon(i)
    );
    return [...items].sort((a, b) => {
      const ta = new Date(a.reviewed_at || a.created_at).getTime();
      const tb = new Date(b.reviewed_at || b.created_at).getTime();
      return tb - ta;
    });
  }, [ideas, kindFilter, priorityFilter, search]);

  const releasesByMonth = useMemo(() => {
    const groups: { label: string; items: Idea[] }[] = [];
    for (const item of releasesList) {
      const label = formatMonthYear(item.reviewed_at || item.created_at);
      const last = groups[groups.length - 1];
      if (last && last.label === label) {
        last.items.push(item);
      } else {
        groups.push({ label, items: [item] });
      }
    }
    return groups;
  }, [releasesList]);

  function jumpToKpi(targetTab: TabId, stage?: 'activas' | 'planificada' | 'en_desarrollo', propStatus?: 'todas' | IdeaStatus) {
    setTab(targetTab);
    if (targetTab === 'roadmap' && stage) {
      setRoadmapStageFilter(stage);
    }
    if (targetTab === 'propuestas' && propStatus) {
      setStatusFilter(propStatus);
    }
  }

  function clearFilters() {
    setSearch('');
    setKindFilter('todos');
    setPriorityFilter('todas');
    setStatusFilter('todas');
    setRoadmapStageFilter('activas');
    setOnlyMine(false);
  }

  const hasActiveFilters =
    search.trim() !== '' ||
    kindFilter !== 'todos' ||
    priorityFilter !== 'todas' ||
    (tab === 'propuestas' && (statusFilter !== 'todas' || onlyMine)) ||
    (tab === 'roadmap' && roadmapStageFilter !== 'activas');

  function renderExpandedDetails(idea: Idea, showReopen: boolean) {
    return (
      <div className="space-y-3 border-t border-slate-100 px-4 pb-4 pt-3">
        <div className="grid grid-cols-1 gap-3 text-sm text-slate-700 md:grid-cols-2">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Problema
            </p>
            <p className="mt-1 whitespace-pre-wrap leading-relaxed">{idea.problem}</p>
          </div>

          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Solución propuesta
            </p>
            <p className="mt-1 whitespace-pre-wrap leading-relaxed">{idea.proposal}</p>
          </div>
        </div>

        {idea.status === 'rechazada' && idea.rejection_reason && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
            <span className="font-semibold">Motivo de descarte:</span> {idea.rejection_reason}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-xs text-slate-500">
            {idea.author_email} · {fmtDateTime(idea.created_at)}
            {idea.reviewed_at && idea.status !== 'borrador' && (
              <> · Actualizado {fmtDateTime(idea.reviewed_at)}</>
            )}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {isOwner && idea.status === 'aprobada' && (
              <select
                value={idea.priority}
                onChange={(e) => changePriority(idea, e.target.value as Priority)}
                aria-label="Cambiar prioridad"
                className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
              >
                <option value="alta">Prioridad: Alta</option>
                <option value="media">Prioridad: Media</option>
                <option value="baja">Prioridad: Baja</option>
              </select>
            )}

            <button
              type="button"
              onClick={() => copyIdea(idea)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              {copiedIdeaId === idea.id ? (
                <>
                  <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copiar spec
                </>
              )}
            </button>

            {canEditIdea(idea) && (
              <button
                type="button"
                onClick={() => openForm(idea)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar
              </button>
            )}

            {isOwner && showReopen && idea.status !== 'borrador' && (
              <button
                type="button"
                onClick={() => reopen(idea)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Volver a revisión
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  function renderTrackingCard(idea: Idea, context: 'roadmap' | 'backlog' | 'releases') {
    const isExpanded = expandedId === idea.id;
    const status = idea.roadmap_status || 'planificada';

    return (
      <div
        key={idea.id}
        className="overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-sm"
      >
        <div className="flex">
          <div className={`w-1 shrink-0 ${PRIORITY_BAR[idea.priority]}`} aria-hidden="true" />
          <div className="min-w-0 flex-1 p-3.5 sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? null : idea.id)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-start gap-2">
                  <h3 className="min-w-0 flex-1 font-semibold leading-snug text-mcqc-dark">
                    {idea.title}
                  </h3>
                  <span className="mt-0.5 shrink-0 text-slate-400">
                    {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </span>
                </div>

                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                  <span className={`font-semibold ${PRIORITY_TEXT[idea.priority]}`}>
                    {PRIORITY_LABELS[idea.priority]}
                  </span>
                  <span>·</span>
                  <span>{KIND_LABELS[idea.kind]}</span>
                  {context === 'releases' && (
                    <>
                      <span>·</span>
                      <span className="font-mono text-emerald-700">
                        {fmtDateTime(idea.reviewed_at || idea.created_at)}
                      </span>
                    </>
                  )}
                </p>
              </button>

              {isOwner && (
                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  {context === 'roadmap' && status === 'planificada' && (
                    <button
                      type="button"
                      onClick={() => moveStatus(idea, 'en_desarrollo')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-mcqc-petrol px-3 text-xs font-medium text-white hover:bg-mcqc-dark"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Iniciar
                    </button>
                  )}

                  {context === 'roadmap' && status === 'en_desarrollo' && (
                    <button
                      type="button"
                      onClick={() => moveStatus(idea, 'hecha')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Implementada
                    </button>
                  )}

                  {context === 'backlog' && (
                    <button
                      type="button"
                      onClick={() => moveStatus(idea, 'planificada')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-mcqc-petrol px-3 text-xs font-medium text-white hover:bg-mcqc-dark"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                      Al Roadmap
                    </button>
                  )}

                  <select
                    value={status}
                    onChange={(e) => moveStatus(idea, e.target.value as TrackingStatus)}
                    aria-label="Cambiar estado"
                    className={`min-h-[38px] rounded-lg border bg-white px-2.5 text-xs font-semibold ${TRACKING_ACCENT[status]}`}
                  >
                    <option value="planificada">Planificada</option>
                    <option value="en_desarrollo">En desarrollo</option>
                    <option value="backlog">Backlog</option>
                    <option value="hecha">Implementada</option>
                  </select>
                </div>
              )}

              {!isOwner && context !== 'releases' && (
                <span className={`text-xs font-semibold ${TRACKING_ACCENT[status].split(' ')[1]}`}>
                  {TRACKING_LABELS[status]}
                </span>
              )}
            </div>
          </div>
        </div>

        {isExpanded && renderExpandedDetails(idea, true)}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Encabezado */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-mcqc-dark">
            <Lightbulb className="h-6 w-6 text-amber-500" />
            Roadmap de Producto
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Flujo de propuestas, entregas activas, backlog futuro y releases implementados.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => void loadIdeas(true)}
            disabled={refreshing}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            title="Actualizar lista desde Supabase"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>

          <button
            type="button"
            onClick={() => openForm()}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white hover:bg-mcqc-dark"
          >
            <Plus className="h-4 w-4" />
            Nueva propuesta
          </button>
        </div>
      </div>

      {/* Avisos */}
      {schemaWarning && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <span>{schemaWarning}</span>
          <button
            type="button"
            onClick={() => setSchemaWarning(null)}
            className="shrink-0 underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {errorMsg && !formOpen && !rejecting && !approving && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="shrink-0 text-xs underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Indicadores compactos */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {[
            {
              label: 'En revisión',
              value: stats.pending,
              accent: 'text-amber-700',
              active: tab === 'propuestas' && statusFilter === 'borrador',
              onClick: () => jumpToKpi('propuestas', undefined, 'borrador'),
            },
            {
              label: 'Planificadas',
              value: stats.planned,
              accent: 'text-sky-700',
              active: tab === 'roadmap' && roadmapStageFilter === 'planificada',
              onClick: () => jumpToKpi('roadmap', 'planificada'),
            },
            {
              label: 'En desarrollo',
              value: stats.inDev,
              accent: 'text-amber-700',
              active: tab === 'roadmap' && roadmapStageFilter === 'en_desarrollo',
              onClick: () => jumpToKpi('roadmap', 'en_desarrollo'),
            },
            {
              label: 'Backlog',
              value: stats.backlog,
              accent: 'text-slate-700',
              active: tab === 'backlog',
              onClick: () => jumpToKpi('backlog'),
            },
            {
              label: 'Implementadas',
              value: stats.done,
              accent: 'text-emerald-700',
              active: tab === 'releases',
              onClick: () => jumpToKpi('releases'),
            },
          ].map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                kpi.active
                  ? 'border-mcqc-petrol bg-mcqc-surface'
                  : 'border-slate-100 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <p className="text-[11px] font-medium text-slate-500">{kpi.label}</p>
              <p className={`mt-0.5 font-mono text-xl font-bold ${kpi.accent}`}>{kpi.value}</p>
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 sm:max-w-[220px]">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${stats.completionPct}%` }}
              />
            </div>
            <span className="font-mono text-xs text-slate-600">
              {stats.completionPct}% entregadas
            </span>
          </div>

          <p className="text-xs text-slate-500">
            <span className="font-mono font-semibold text-mcqc-dark">{stats.approvedTotal}</span>{' '}
            aprobadas ·{' '}
            <span className="font-mono font-semibold text-mcqc-dark">{ideas.length}</span>{' '}
            en total
          </p>
        </div>
      </div>

      {/* 4 pestañas principales */}
      <div className="overflow-x-auto border-b border-slate-200">
        <div className="flex min-w-max gap-1">
          {(
            [
              { id: 'propuestas', label: 'Propuestas', icon: Inbox, count: stats.pending, highlight: isOwner && stats.pending > 0 },
              { id: 'roadmap', label: 'Roadmap', icon: Rocket, count: stats.active, highlight: false },
              { id: 'backlog', label: 'Backlog', icon: Archive, count: stats.backlog, highlight: false },
              { id: 'releases', label: 'Releases', icon: History, count: stats.done, highlight: false },
            ] as const
          ).map(({ id, label, icon: Icon, count, highlight }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors sm:px-4 ${
                tab === id
                  ? 'border-mcqc-petrol text-mcqc-petrol'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
              <span
                className={`font-mono text-xs ${
                  highlight ? 'font-bold text-amber-700' : 'text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Barra de filtros */}
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <div className="relative min-w-0 flex-1 md:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar título o problema..."
            className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {tab === 'propuestas' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'todas' | IdeaStatus)}
              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
            >
              <option value="todas">Todos los estados</option>
              {(Object.keys(STATUS_LABELS) as IdeaStatus[]).map((key) => (
                <option key={key} value={key}>
                  {STATUS_LABELS[key]}
                </option>
              ))}
            </select>
          )}

          {tab === 'roadmap' && (
            <select
              value={roadmapStageFilter}
              onChange={(e) =>
                setRoadmapStageFilter(e.target.value as 'activas' | 'planificada' | 'en_desarrollo')
              }
              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
            >
              <option value="activas">Todas activas</option>
              <option value="planificada">Planificada</option>
              <option value="en_desarrollo">En desarrollo</option>
            </select>
          )}

          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as 'todos' | Kind)}
            className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
          >
            <option value="todos">Todos los tipos</option>
            {(Object.keys(KIND_LABELS) as Kind[]).map((key) => (
              <option key={key} value={key}>
                {KIND_LABELS[key]}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'todas' | Priority)}
            className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
          >
            <option value="todas">Todas prioridades</option>
            {(Object.keys(PRIORITY_LABELS) as Priority[]).map((key) => (
              <option key={key} value={key}>
                {PRIORITY_LABELS[key]}
              </option>
            ))}
          </select>

          {tab !== 'releases' && (
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
            >
              <option value="prioridad">Orden: Prioridad</option>
              <option value="recientes">Más recientes</option>
              <option value="antiguas">Más antiguas</option>
            </select>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 md:ml-auto">
          {tab === 'propuestas' && (
            <label className="inline-flex min-h-[38px] items-center gap-1.5 px-1 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={onlyMine}
                onChange={(e) => setOnlyMine(e.target.checked)}
              />
              Solo las mías
            </label>
          )}

          {tab === 'roadmap' && (
            <div className="hidden items-center overflow-hidden rounded-lg border border-slate-200 bg-white md:flex">
              <button
                type="button"
                onClick={() => setRoadmapLayout('lista')}
                className={`inline-flex min-h-[36px] items-center gap-1 px-2.5 text-xs font-medium ${
                  roadmapLayout === 'lista'
                    ? 'bg-mcqc-petrol text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
                title="Vista lista"
              >
                <List className="h-3.5 w-3.5" />
                Lista
              </button>
              <button
                type="button"
                onClick={() => setRoadmapLayout('columnas')}
                className={`inline-flex min-h-[36px] items-center gap-1 px-2.5 text-xs font-medium ${
                  roadmapLayout === 'columnas'
                    ? 'bg-mcqc-petrol text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
                title="Vista columnas"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Columnas
              </button>
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-mcqc-petrol underline hover:text-mcqc-dark"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {/* Contenido de la pestaña */}
      {loading ? (
        <p className="p-8 text-center text-sm text-slate-500">Cargando roadmap...</p>
      ) : tab === 'propuestas' ? (
        <div className="space-y-3">
          {!isOwner && (
            <p className="text-xs text-slate-500">
              Cualquier usuario puede enviar propuestas. La aprobación y priorización es exclusiva del propietario del producto.
            </p>
          )}

          {proposalsList.map((idea) => {
            const isExpanded = expandedId === idea.id;

            return (
              <div
                key={idea.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-sm"
              >
                <div className="p-3.5 sm:p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : idea.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-start gap-2">
                        <h3 className="min-w-0 flex-1 font-semibold leading-snug text-mcqc-dark">
                          {idea.title}
                        </h3>
                        <span className="mt-0.5 shrink-0 text-slate-400">
                          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </span>
                      </div>

                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className={`font-semibold ${STATUS_COLOR[idea.status]}`}>
                          {STATUS_LABELS[idea.status]}
                        </span>
                        {idea.status === 'aprobada' && idea.roadmap_status && (
                          <>
                            <span>→</span>
                            <span className="font-medium text-slate-700">
                              {TRACKING_LABELS[idea.roadmap_status]}
                            </span>
                          </>
                        )}
                        <span>·</span>
                        <span>{KIND_LABELS[idea.kind]}</span>
                        {idea.status !== 'borrador' && (
                          <>
                            <span>·</span>
                            <span className={PRIORITY_TEXT[idea.priority]}>
                              {PRIORITY_LABELS[idea.priority]}
                            </span>
                          </>
                        )}
                      </p>

                      {!isExpanded && (
                        <p className="mt-1.5 line-clamp-2 text-xs text-slate-500">
                          {idea.problem}
                        </p>
                      )}
                    </button>

                    {isOwner && idea.status === 'borrador' && (
                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          onClick={() => openApproveModal(idea)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Aprobar
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setErrorMsg(null);
                            setReason('');
                            setRejecting(idea);
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          Descartar
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {isExpanded && renderExpandedDetails(idea, true)}
              </div>
            );
          })}

          {proposalsList.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No hay propuestas con esos filtros.
            </div>
          )}
        </div>
      ) : tab === 'roadmap' ? (
        roadmapLayout === 'columnas' ? (
          <div className="hidden grid-cols-2 gap-4 md:grid">
            {(['planificada', 'en_desarrollo'] as const).map((stage) => {
              const items = roadmapList.filter((i) => i.roadmap_status === stage);
              return (
                <div key={stage} className="space-y-3">
                  <div
                    className={`flex items-center justify-between border-b-2 pb-2 ${
                      stage === 'planificada' ? 'border-sky-300' : 'border-amber-300'
                    }`}
                  >
                    <h2 className="text-sm font-bold text-mcqc-dark">
                      {TRACKING_LABELS[stage]}
                    </h2>
                    <span className="font-mono text-xs text-slate-500">{items.length}</span>
                  </div>

                  {items.map((idea) => renderTrackingCard(idea, 'roadmap'))}

                  {items.length === 0 && (
                    <p className="rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
                      Sin elementos en {TRACKING_LABELS[stage].toLowerCase()}.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2.5">
            {roadmapList.map((idea) => renderTrackingCard(idea, 'roadmap'))}

            {roadmapList.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No hay mejoras activas en el Roadmap con esos filtros.
              </div>
            )}
          </div>
        )
      ) : tab === 'backlog' ? (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">
            Iniciativas aprobadas para futuro desarrollo que no son prioridad actual. Muévelas al Roadmap cuando quieras iniciarlas.
          </p>

          <div className="space-y-2.5">
            {backlogList.map((idea) => renderTrackingCard(idea, 'backlog'))}

            {backlogList.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No hay elementos en el Backlog con esos filtros.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-sm font-bold text-mcqc-dark">
                Historial de mejoras implementadas
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Registro cronológico de entregas finalizadas. Consulta las versiones publicadas en GitHub Releases.
              </p>
            </div>

            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-mcqc-petrol/30 bg-mcqc-surface px-3.5 text-xs font-semibold text-mcqc-petrol transition-colors hover:bg-mcqc-petrol hover:text-white"
            >
              <span>Ver releases en GitHub</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          {releasesByMonth.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Aún no hay mejoras implementadas con esos filtros.
            </div>
          ) : (
            <div className="space-y-5">
              {releasesByMonth.map((group) => (
                <div key={group.label} className="space-y-2.5">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      {group.label}
                    </h3>
                    <span className="font-mono text-xs text-slate-400">
                      {group.items.length}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {group.items.map((idea) => renderTrackingCard(idea, 'releases'))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* En móvil, si estaba en columnas, mostrar igual la lista */}
      {!loading && tab === 'roadmap' && roadmapLayout === 'columnas' && (
        <div className="space-y-2.5 md:hidden">
          {roadmapList.map((idea) => renderTrackingCard(idea, 'roadmap'))}
          {roadmapList.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No hay mejoras activas en el Roadmap con esos filtros.
            </div>
          )}
        </div>
      )}

      {/* Modal: Nueva / Editar propuesta */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingIdea ? 'Editar propuesta' : 'Nueva propuesta'}
        maxWidth="lg"
      >
        <form onSubmit={saveIdea} className="space-y-3">
          {errorMsg && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {errorMsg}
            </div>
          )}

          <input
            required
            maxLength={120}
            placeholder="Título corto *"
            value={fTitle}
            onChange={(e) => setFTitle(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />

          <div className={`grid gap-2 ${isOwner ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <select
              value={fKind}
              onChange={(e) => setFKind(e.target.value as Kind)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              {Object.entries(KIND_LABELS).map(([key, value]) => (
                <option key={key} value={key}>
                  {value}
                </option>
              ))}
            </select>

            {isOwner && (
              <select
                value={fPriority}
                onChange={(e) => setFPriority(e.target.value as Priority)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="alta">Prioridad: Alta</option>
                <option value="media">Prioridad: Media</option>
                <option value="baja">Prioridad: Baja</option>
              </select>
            )}
          </div>

          <textarea
            required
            rows={3}
            placeholder="¿Qué problema hay hoy? *"
            value={fProblem}
            onChange={(e) => setFProblem(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />

          <textarea
            required
            rows={3}
            placeholder="¿Cómo te gustaría que funcionara? *"
            value={fProposal}
            onChange={(e) => setFProposal(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {saving ? 'Guardando...' : editingIdea ? 'Guardar cambios' : 'Enviar propuesta'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Aprobar propuesta */}
      <Modal
        open={approving !== null}
        onClose={() => setApproving(null)}
        title="Aprobar propuesta"
      >
        <form onSubmit={confirmApprove} className="space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {errorMsg}
            </div>
          )}

          {approving && (
            <p className="text-sm font-medium text-mcqc-dark">«{approving.title}»</p>
          )}

          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-600">Prioridad</p>
            <div className="grid grid-cols-3 gap-2">
              {(['alta', 'media', 'baja'] as Priority[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setApprovePriority(p)}
                  className={`min-h-[40px] rounded-lg border text-sm font-medium transition-colors ${
                    approvePriority === p
                      ? 'border-mcqc-petrol bg-mcqc-petrol text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {PRIORITY_LABELS[p]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-600">Destino</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setApproveDest('planificada')}
                className={`flex min-h-[48px] items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                  approveDest === 'planificada'
                    ? 'border-mcqc-petrol bg-mcqc-surface text-mcqc-dark'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>
                  <span className="block font-semibold">Roadmap</span>
                  <span className="text-xs text-slate-500">Planificada para desarrollo</span>
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setApproveDest('backlog')}
                className={`flex min-h-[48px] items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                  approveDest === 'backlog'
                    ? 'border-mcqc-petrol bg-mcqc-surface text-mcqc-dark'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>
                  <span className="block font-semibold">Backlog</span>
                  <span className="text-xs text-slate-500">A futuro, no prioritaria</span>
                </span>
                <Archive className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setApproving(null)}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              Confirmar aprobación
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Descartar propuesta */}
      <Modal
        open={rejecting !== null}
        onClose={() => setRejecting(null)}
        title="Descartar propuesta"
      >
        <form onSubmit={confirmReject} className="space-y-3">
          {errorMsg && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {errorMsg}
            </div>
          )}

          {rejecting && <p className="text-sm text-slate-600">«{rejecting.title}»</p>}

          <textarea
            required
            rows={3}
            placeholder="Motivo del descarte *"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRejecting(null)}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={reason.trim().length === 0}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              Descartar
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
