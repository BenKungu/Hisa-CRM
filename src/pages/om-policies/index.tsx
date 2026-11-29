import { useState, useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Table } from 'antd';
import 'bootstrap/dist/css/bootstrap.css';
import { itemRender, onShowSizeChange } from '../paginationfunction';
import SidebarNav from '../sidebar';
import Header from '../header';
import { Eye, Search, X, Upload, FileText, Link2, Filter } from 'react-feather';
import { omService } from '../../services/om';
import { useIsMobile } from '../../hooks/useIsMobile';
import { saveExcel } from '../../utils/saveExcel';

// ==========================================================================
// TYPES
// ==========================================================================

interface OmPolicy {
  id: string;
  contract_id: string;
  client_name: string | null;
  phone_no: string | null;
  contract_type: string | null;
  om_agent_code: string | null;
  om_agent_name: string | null;
  om_agent_status: string | null;
  manager_name: string | null;
  payment_method: string | null;
  premium_frequency: string | null;
  premium: string | null;
  payment_start_date: string | null;
  payment_status: string | null;
  status_reason: string | null;
  payment_position: string | null;
  reversal_position: string | null;
  premium_arrears: string | null;
  client_id: string | null;
  matched_by: string | null;
  source_file: string | null;
  updated_at: string;
  client?: { id: string; full_name: string | null; client_name: string | null; id_no: string | null; phone_no?: string | null } | null;
  audits?: { id: string; field: string; old_value: string | null; new_value: string | null; changed_at: string }[];
}

interface OmStats {
  total: number;
  active: number;
  inactive: number;
  linked: number;
  linkedClients: number;
  inArrears: number;
  activePremium: number;
  activeArrears: number;
}

const EMPTY_FILTERS = { reason: '', product: '', frequency: '', method: '', agent: '', linked: '', arrears: false };

// Distinct non-empty values of a field, most common first
const optionsFor = (rows: OmPolicy[], field: keyof OmPolicy) => {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const v = r[field] as string | null;
    if (v) counts.set(v, (counts.get(v) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, count }));
};

const matchLabel = (matchedBy: string | null) =>
  matchedBy === 'name_exact' ? 'Matched by exact full name.' : 'Matched by phone number and name.';

interface UploadResult {
  newPolicies: number;
  updatedPolicies: number;
  unchanged: number;
  linked: number;
  skipped: number;
  errors: string[];
}

const OM_GREEN = '#2a9d36';

const FIELD_LABELS: Record<string, string> = {
  payment_status: 'Status',
  status_reason: 'Status Reason',
  premium: 'Premium',
  premium_frequency: 'Frequency',
  premium_arrears: 'Arrears',
  payment_method: 'Payment Method',
};

// ==========================================================================
// HELPERS
// ==========================================================================

const formatCurrency = (value: any) => {
  const n = Number(value);
  if (value === null || value === undefined || isNaN(n)) return '—';
  return n.toLocaleString('en-KE', { maximumFractionDigits: 0 });
};

const formatDate = (value: string | null) => {
  if (!value) return '—';
  const d = new Date(value);
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

/** Title-case an OM code: "CANCELLED(NOT-TAKEN-UP)" -> "Cancelled (Not Taken Up)". */
const prettyLabel = (text: string | null) =>
  (text || '')
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\(/g, ' (')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(^|[\s(])\S/g, (c) => c.toUpperCase());

/** Status badge colours, same palette and icons as the ABSA policies page. */
const omStatusStyle = (reason: string | null, status: string | null) => {
  const r = (reason || status || '').toUpperCase();
  if (!r) return { bg: '#6c757d', icon: '' };
  if (r.includes('PENDING')) return { bg: '#94a3b8', icon: '?' };          // Light slate — awaiting
  if (r.startsWith('CANCELLED')) return { bg: '#c70e2a', icon: '✕' };     // Red — terminated
  if (r.includes('LAPSED') || r.includes('NEGATIVE') || r.includes('LOAN'))
    return { bg: '#d97706', icon: '⚠' };                                   // Amber — at risk
  if (r === 'ENCASHED') return { bg: '#6f42c1', icon: '↩' };              // Purple — client exited
  if (r === 'PAID-UP') return { bg: '#0284c7', icon: '✓' };               // Blue — settled
  if (r === 'ACTIVE') return { bg: '#2a9d36', icon: '●' };                // Green — in force
  return { bg: '#475569', icon: '⊘' };                                    // Dark slate — expired, death, declined
};

/** One badge: the status reason (falls back to payment status). */
const OmStatusBadge = ({ policy }: { policy: Pick<OmPolicy, 'payment_status' | 'status_reason'> }) => {
  const style = omStatusStyle(policy.status_reason, policy.payment_status);
  const label = prettyLabel(policy.status_reason || policy.payment_status) || '—';
  return (
    <span
      className="status-badge"
      style={{ backgroundColor: style.bg }}
      title={`Payment status: ${policy.payment_status || '—'}${policy.status_reason ? ` · Reason: ${policy.status_reason}` : ''}`}
    >
      {style.icon} {label}
    </span>
  );
};

/** Frequency chip colour, same as the ABSA policies page. */
const frequencyColor = (freq: string) => {
  const f = freq.toLowerCase();
  if (f.includes('month')) return '#0d6efd';
  if (f.includes('year') || f.includes('annual')) return '#2a9d36';
  if (f.includes('quarter')) return '#fd7e14';
  if (f.includes('half') || f.includes('semi')) return '#6f42c1';
  return '#6c757d';
};

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
};

const getAvatarColor = (name: string) => ['#2c3e8f', '#6f42c1'][(name?.length || 0) % 2];

const linkedClientName = (p: OmPolicy) => p.client?.full_name || p.client?.client_name || '';

// ==========================================================================
// COMPONENT
// ==========================================================================

const OmPolicies = () => {
  const isMobile = useIsMobile();

  const [data, setData] = useState<OmPolicy[]>([]);
  const [stats, setStats] = useState<OmStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const location = useLocation();

  // Search is server-side; the other filters run on the loaded rows
  const [searchTerm, setSearchTerm] = useState(() => new URLSearchParams(location.search).get('search') || '');
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  // View modal
  const [selected, setSelected] = useState<OmPolicy | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<UploadResult | null>(null);
  const [uploadError, setUploadError] = useState('');

  const setFilter = (key: keyof typeof EMPTY_FILTERS, value: any) => setFilters((f) => ({ ...f, [key]: value }));

  const hasActiveFilters = () =>
    !!(searchTerm.trim() || Object.entries(filters).some(([, v]) => v));

  const loadPolicies = async () => {
    setLoading(true);
    setError('');
    try {
      const params: any = {};
      if (searchTerm.trim()) params.search = searchTerm.trim();
      const response = await omService.getOmPolicies(params);
      if (response.success) setData(response.data);
      else setError('Failed to load Old Mutual policies');
    } catch (err: any) {
      setError(err.error || 'Failed to load Old Mutual policies');
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const response = await omService.getOmStats();
      if (response.success) setStats(response.data);
    } catch {
      // Stats are informational only
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  // Debounced server-side search
  useEffect(() => {
    const t = setTimeout(loadPolicies, searchTerm ? 350 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm]);

  const clearFilters = () => {
    setSearchTerm('');
    setFilters(EMPTY_FILTERS);
  };

  const [showFilters, setShowFilters] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  /** Excel of exactly what is shown (search + filters), like the ABSA export. */
  const handleExport = async () => {
    if (!hasActiveFilters() || filteredData.length === 0) return;
    setDownloading(true);
    try {
      const blob = await omService.exportOm(filteredData.map((p) => p.contract_id));
      await saveExcel(blob, `om_policies_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch {
      alert('Failed to download.');
    } finally {
      setDownloading(false);
    }
  };

  // Dropdown options come from the data itself
  const reasonOptions = useMemo(() => optionsFor(data, 'status_reason'), [data]);
  const productOptions = useMemo(() => optionsFor(data, 'contract_type'), [data]);
  const frequencyOptions = useMemo(() => optionsFor(data, 'premium_frequency'), [data]);
  const methodOptions = useMemo(() => optionsFor(data, 'payment_method'), [data]);
  const agentOptions = useMemo(() => optionsFor(data, 'om_agent_name'), [data]);

  const filteredData = useMemo(
    () =>
      data.filter((p) => {
        if (filters.reason && p.status_reason !== filters.reason) return false;
        if (filters.product && p.contract_type !== filters.product) return false;
        if (filters.frequency && p.premium_frequency !== filters.frequency) return false;
        if (filters.method && p.payment_method !== filters.method) return false;
        if (filters.agent && p.om_agent_name !== filters.agent) return false;
        if (filters.linked === 'yes' && !p.client_id) return false;
        if (filters.linked === 'no' && p.client_id) return false;
        if (filters.arrears && !(Number(p.premium_arrears || 0) > 0)) return false;
        return true;
      }),
    [data, filters]
  );

  const openView = async (policy: OmPolicy) => {
    setSelected(policy);
    setLoadingDetail(true);
    try {
      const response = await omService.getOmPolicy(policy.id);
      if (response.success) setSelected(response.data);
    } catch {
      // Keep the row data if the detail call fails
    } finally {
      setLoadingDetail(false);
    }
  };

  const closeView = () => setSelected(null);

  const openUpload = () => {
    setUploadFile(null);
    setUploadResult(null);
    setUploadError('');
    setUploadOpen(true);
  };

  const closeUpload = () => {
    if (uploading) return;
    setUploadOpen(false);
  };

  const handleUpload = async () => {
    if (!uploadFile) {
      setUploadError('Please choose an Old Mutual Premium Arrears Report first.');
      return;
    }
    setUploading(true);
    setUploadError('');
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      const response = await omService.importOm(formData);
      if (response.success) {
        setUploadResult(response.data);
        await Promise.all([loadPolicies(), loadStats()]);
      } else {
        setUploadError(response.error || 'Import failed');
      }
    } catch (err: any) {
      setUploadError(err.error || 'Import failed');
    } finally {
      setUploading(false);
    }
  };

  // ==========================================================================
  // TABLE
  // ==========================================================================

  /** Filter dropdown look, same as the ABSA filter buttons; highlighted when set. */
  const filterStyle = (active: boolean) => ({
    fontSize: '12px', backgroundColor: active ? '#fff' : '#f8f9fa',
    border: `1px solid ${active ? '#2a9d36' : '#d1d5db'}`, borderRadius: '6px',
    padding: '4px 28px 4px 12px', color: '#333', width: 'auto',
    fontWeight: active ? 600 : 400,
  });

  const columns = [
    {
      title: 'Contract ID',
      dataIndex: 'contract_id',
      width: 150,
      render: (text: string) => (
        <span className="cell-reference">
          <FileText size={12} />
          {text}
        </span>
      ),
      sorter: (a: OmPolicy, b: OmPolicy) => a.contract_id.localeCompare(b.contract_id),
    },
    {
      title: 'Client',
      dataIndex: 'client_name',
      width: 240,
      render: (text: string | null, record: OmPolicy) => {
        const name = text || 'No name';
        return (
          <div className="d-flex align-items-center justify-content-between w-100">
            <div className="cell-client">
              <span className="cell-avatar" style={{ backgroundColor: getAvatarColor(name) }}>
                {getInitials(name)}
              </span>
              <span className="cell-client-name">{name}</span>
              {record.client_id && (
                <span className="text-success d-inline-flex" title={`Linked to CRM client: ${linkedClientName(record)}`}>
                  <Link2 size={12} />
                </span>
              )}
            </div>
            <button
              className="btn btn-sm btn-link p-1 text-muted"
              onClick={() => openView(record)}
              title="Quick View"
              style={{ textDecoration: 'none' }}
            >
              <Eye size={16} />
            </button>
          </div>
        );
      },
      sorter: (a: OmPolicy, b: OmPolicy) => (a.client_name || '').localeCompare(b.client_name || ''),
    },
    {
      title: 'Product',
      dataIndex: 'contract_type',
      width: 220,
      render: (text: string | null) => <span className="cell-text-primary">{text || '—'}</span>,
      sorter: (a: OmPolicy, b: OmPolicy) => (a.contract_type || '').localeCompare(b.contract_type || ''),
    },
    {
      title: 'Frequency',
      dataIndex: 'premium_frequency',
      width: 110,
      render: (text: string | null) => {
        if (!text) return <span className="cell-text-muted">—</span>;
        const color = frequencyColor(text);
        return (
          <span className="chip" style={{ color, backgroundColor: color + '15' }}>
            {prettyLabel(text)}
          </span>
        );
      },
    },
    {
      title: 'Payment',
      dataIndex: 'payment_method',
      width: 120,
      render: (text: string | null) => <span className="cell-text-primary">{text || '—'}</span>,
    },
    {
      title: 'Premium',
      dataIndex: 'premium',
      width: 120,
      align: 'right' as const,
      render: (value: any) => <span className="fw-semibold" style={{ color: OM_GREEN }}>KES {formatCurrency(value)}</span>,
      sorter: (a: OmPolicy, b: OmPolicy) => Number(a.premium || 0) - Number(b.premium || 0),
    },
    {
      title: 'Status',
      dataIndex: 'payment_status',
      width: 170,
      render: (_: string | null, record: OmPolicy) => <OmStatusBadge policy={record} />,
      sorter: (a: OmPolicy, b: OmPolicy) =>
        (a.status_reason || a.payment_status || '').localeCompare(b.status_reason || b.payment_status || ''),
    },
    {
      title: 'Arrears',
      dataIndex: 'premium_arrears',
      width: 120,
      align: 'right' as const,
      render: (value: any) => {
        const n = Number(value || 0);
        return <span className={n > 0 ? 'fw-semibold text-danger' : 'text-muted'}>{formatCurrency(value)}</span>;
      },
      sorter: (a: OmPolicy, b: OmPolicy) => Number(a.premium_arrears || 0) - Number(b.premium_arrears || 0),
    },
    {
      title: 'Start Date',
      dataIndex: 'payment_start_date',
      width: 120,
      render: (value: string | null) => <span className="cell-text-primary">{formatDate(value)}</span>,
      sorter: (a: OmPolicy, b: OmPolicy) =>
        new Date(a.payment_start_date || 0).getTime() - new Date(b.payment_start_date || 0).getTime(),
    },
    {
      title: 'Agent',
      dataIndex: 'om_agent_name',
      width: 200,
      render: (text: string | null, record: OmPolicy) => (
        <div className="cell-stack">
          <span className="cell-text-primary">{text || '—'}</span>
          {record.manager_name && record.manager_name !== text && (
            <span className="cell-text-muted">Mgr: {record.manager_name}</span>
          )}
        </div>
      ),
    },
    {
      title: 'Action',
      key: 'action',
      width: 70,
      fixed: 'right' as const,
      align: 'center' as const,
      render: (_: any, record: OmPolicy) => (
        <button className="btn-icon btn-icon--success" onClick={() => openView(record)} title="View">
          <Eye size={13} />
        </button>
      ),
    },
  ];

  const rowClassName = (_record: any, index: number) =>
    index % 2 === 0 ? 'table-row-even' : 'table-row-odd';

  // ==========================================================================
  // RENDER
  // ==========================================================================

  return (
    <>
      <Header />
      <SidebarNav />

      <div className="page-wrapper">
        <div className="content container-fluid">

          {/* Page header */}
          <div className="page-header">
            <div className="row">
              <div className="col-sm-7">
                <h3 className="page-title">Old Mutual Policies</h3>
                <ul className="breadcrumb">
                  <li className="breadcrumb-item">
                    <Link to="/admin-dashboard">Dashboard</Link>
                  </li>
                  <li className="breadcrumb-item active">Old Mutual Policies</li>
                </ul>
              </div>
              <div className="col-sm-5 text-end">
                <button
                  className="btn btn-primary"
                  onClick={openUpload}
                  style={{ backgroundColor: OM_GREEN, borderColor: OM_GREEN }}
                >
                  <Upload size={16} className="me-1" /> Upload OM Report
                </button>
              </div>
            </div>
          </div>

          {error && <div className="alert alert-danger">{error}</div>}

          <div className="row">
            <div className="col-sm-12">
              <div className="card">

                {/* ---------- Card header ---------- */}
                <div className="card-header">
                  <div className="row align-items-center g-2">
                    <div className="col-12 col-md">
                      <h5 className="card-title mb-0">All Old Mutual Policies</h5>
                      <div className="d-flex align-items-center flex-wrap gap-3 mt-1">
                        <span>
                          <span className="fw-bold fs-5" style={{ color: OM_GREEN }}>{filteredData.length}</span>
                          <span className="text-muted ms-1 small">{hasActiveFilters() ? 'Shown' : 'Total'}</span>
                        </span>
                        {stats && (
                          <>
                            <span className="small"><span className="fw-semibold text-success">{stats.active}</span> <span className="text-muted">Active</span></span>
                            <span className="small"><span className="fw-semibold text-secondary">{stats.inactive}</span> <span className="text-muted">Inactive</span></span>
                            <span className="small"><span className="fw-semibold text-danger">{stats.inArrears}</span> <span className="text-muted">Active in arrears</span></span>
                            <span className="small"><span className="fw-semibold text-primary">{stats.linked}</span> <span className="text-muted">Linked to {stats.linkedClients} clients</span></span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="col-12 col-md-auto">
                      <div className="d-flex align-items-center gap-2 flex-wrap">
                        {/* Search */}
                        <div className="input-group input-group-sm" style={{ width: isMobile ? '100%' : '220px' }}>
                          <span className="input-group-text bg-white">
                            <Search size={14} className="text-muted" />
                          </span>
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Search..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                          />
                        </div>
                        {/* Filter toggle */}
                        <button
                          className="btn btn-sm"
                          onClick={() => setShowFilters(!showFilters)}
                          style={{
                            backgroundColor: showFilters || activeFilterCount > 0 ? '#2a9d36' : '#f1f3f5',
                            color: showFilters || activeFilterCount > 0 ? '#fff' : '#333',
                            border: 'none', borderRadius: '4px', padding: '4px 10px', fontSize: '12px'
                          }}
                        >
                          <Filter size={14} className="me-1" />
                          Filters
                          {activeFilterCount > 0 && (
                            <span className="badge bg-white text-dark ms-1" style={{ fontSize: '10px' }}>{activeFilterCount}</span>
                          )}
                        </button>
                        {/* Clear */}
                        {hasActiveFilters() && (
                          <button
                            className="btn btn-sm btn-outline-danger"
                            onClick={clearFilters}
                            style={{ fontSize: '11px', padding: '4px 8px' }}
                          >
                            <X size={12} className="me-1" /> Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* ---------- Filter bar ---------- */}
                  {showFilters && (
                    <div className="row mt-2 pt-2" style={{ borderTop: '1px solid #eee' }}>
                      <div className="col-12">
                        <div className="d-flex flex-wrap align-items-center gap-2">
                          <select className="form-select form-select-sm" style={filterStyle(!!filters.reason)} value={filters.reason} onChange={(e) => setFilter('reason', e.target.value)}>
                            <option value="">All statuses</option>
                            {reasonOptions.map((o) => (
                              <option key={o.value} value={o.value}>{o.value} ({o.count})</option>
                            ))}
                          </select>
                          <select className="form-select form-select-sm" style={filterStyle(!!filters.product)} value={filters.product} onChange={(e) => setFilter('product', e.target.value)}>
                            <option value="">All products</option>
                            {productOptions.map((o) => (
                              <option key={o.value} value={o.value}>{o.value} ({o.count})</option>
                            ))}
                          </select>
                          <select className="form-select form-select-sm" style={filterStyle(!!filters.frequency)} value={filters.frequency} onChange={(e) => setFilter('frequency', e.target.value)}>
                            <option value="">All frequencies</option>
                            {frequencyOptions.map((o) => (
                              <option key={o.value} value={o.value}>{o.value} ({o.count})</option>
                            ))}
                          </select>
                          <select className="form-select form-select-sm" style={filterStyle(!!filters.method)} value={filters.method} onChange={(e) => setFilter('method', e.target.value)}>
                            <option value="">All payment methods</option>
                            {methodOptions.map((o) => (
                              <option key={o.value} value={o.value}>{o.value} ({o.count})</option>
                            ))}
                          </select>
                          <select className="form-select form-select-sm" style={filterStyle(!!filters.agent)} value={filters.agent} onChange={(e) => setFilter('agent', e.target.value)}>
                            <option value="">All agents</option>
                            {agentOptions.map((o) => (
                              <option key={o.value} value={o.value}>{o.value} ({o.count})</option>
                            ))}
                          </select>
                          <select className="form-select form-select-sm" style={filterStyle(!!filters.linked)} value={filters.linked} onChange={(e) => setFilter('linked', e.target.value)}>
                            <option value="">Linked & not linked</option>
                            <option value="yes">Linked to client</option>
                            <option value="no">Not linked</option>
                          </select>
                          <div className="form-check form-check-inline mb-0 ms-1">
                            <input
                              id="om-arrears"
                              type="checkbox"
                              className="form-check-input"
                              checked={filters.arrears}
                              onChange={(e) => setFilter('arrears', e.target.checked)}
                            />
                            <label className="form-check-label small" htmlFor="om-arrears">In arrears</label>
                          </div>
                          {/* Export */}
                          <button
                            className="btn"
                            onClick={handleExport}
                            disabled={!hasActiveFilters() || downloading || filteredData.length === 0}
                            title={hasActiveFilters() ? `Download the ${filteredData.length} rows shown` : 'Search or filter first'}
                            style={{
                              backgroundColor: hasActiveFilters() ? '#2a9d36' : '#6c757d',
                              color: '#fff', border: 'none', borderRadius: '4px',
                              padding: '4px 12px', fontSize: '13px', fontWeight: '500',
                              opacity: hasActiveFilters() ? 1 : 0.6,
                              cursor: hasActiveFilters() ? 'pointer' : 'not-allowed'
                            }}
                          >
                            <FileText size={14} className="me-1" />
                            {downloading ? 'Exporting...' : 'Download Excel'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* ---------- Table / cards ---------- */}
                <div className="card-body">
                  {isMobile ? (
                    <div className="m-card-list">
                      {loading && <div className="m-card__empty">Loading…</div>}
                      {!loading && filteredData.length === 0 && <div className="m-card__empty">No Old Mutual policies found</div>}
                      {!loading && filteredData.map((p) => (
                        <div key={p.id} className="m-card" onClick={() => openView(p)}>
                          <div className="m-card__top">
                            <span className="m-card__ref">
                              <FileText size={12} />
                              {p.contract_id}
                            </span>
                            <div className="d-flex align-items-center gap-2">
                              <OmStatusBadge policy={p} />
                              <button
                                className="btn btn-sm btn-link p-0 text-muted"
                                onClick={(e) => { e.stopPropagation(); openView(p); }}
                                title="View"
                              >
                                <Eye size={16} />
                              </button>
                            </div>
                          </div>
                          <div className="m-card__client">
                            <div className="cell-stack">
                              <span className="m-card__client-name">{p.client_name || 'No name'}</span>
                              <span className={`cell-text-muted ${p.client_id ? 'text-success' : ''}`}>
                                {p.client_id ? `Linked: ${linkedClientName(p)}` : 'Not linked'}
                              </span>
                            </div>
                          </div>
                          <div className="m-card__meta">
                            <span className="cell-text-muted">{p.contract_type || '—'}</span>
                            <span className="m-card__premium">KES {formatCurrency(p.premium)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="table-responsive app-table-wrap">
                      <Table
                        loading={loading}
                        rowClassName={rowClassName}
                        pagination={{
                          total: filteredData.length,
                          showTotal: (total, range) => `Showing ${range[0]} to ${range[1]} of ${total} policies`,
                          showSizeChanger: true,
                          onShowSizeChange: onShowSizeChange,
                          itemRender: itemRender,
                          defaultPageSize: 25,
                        }}
                        columns={columns}
                        dataSource={filteredData}
                        rowKey={(record) => record.id}
                        locale={{ emptyText: 'No Old Mutual policies found' }}
                        size="small"
                        scroll={{ x: 'max-content' }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .table-row-even > td { background-color: #ffffff !important; }
        .table-row-odd > td { background-color: #f1f5f9 !important; }
        .table-row-even:hover > td { background-color: #e0e7ff !important; }
        .table-row-odd:hover > td { background-color: #e0e7ff !important; }
        .ant-table-cell-fix-right { background-color: inherit !important; z-index: 2; }
        .ant-table-thead > tr > th {
          background-color: #e2e8f0 !important;
          font-weight: 600 !important;
          color: #1e293b !important;
          padding: 12px 12px !important;
          border-bottom: 2px solid #cbd5e1 !important;
        }
        .ant-table-tbody > tr > td { padding: 10px 12px !important; }
        .ant-table-tbody > tr > td:first-child { border-left: 3px solid transparent; }
        .ant-table-tbody > tr.table-row-even:hover > td:first-child,
        .ant-table-tbody > tr.table-row-odd:hover > td:first-child { border-left-color: ${OM_GREEN}; }
      `}</style>

      {/* =====================================================================
          MODAL – View OM policy
          ===================================================================== */}
      {selected && (
        <div className="modal show d-block app-modal app-modal--lg" tabIndex={-1} role="dialog">
          <div className="modal-dialog modal-dialog-centered" role="document">
            <div className="modal-content">
              <div className="modal-header app-modal__header app-modal__header--om">
                <h5 className="modal-title">Old Mutual Policy</h5>
                <button type="button" className="btn-close" onClick={closeView} />
              </div>
              <div className="modal-body">
                <div className="app-modal__hero app-modal__hero--green d-block">
                  <div className="row">
                    <div className="col-12 col-sm-7">
                      <h5 className="app-modal__hero-title">{selected.contract_id}</h5>
                      <div className="app-modal__hero-sub">{selected.contract_type || '—'}</div>
                      <div className="app-modal__hero-meta">Old Mutual · Source: {selected.source_file || '—'}</div>
                    </div>
                    <div className="col-12 col-sm-5 text-sm-end mt-2 mt-sm-0">
                      <OmStatusBadge policy={selected} />
                      <div className="app-modal__small text-muted mt-1">Payment status: {selected.payment_status || '—'}</div>
                    </div>
                  </div>
                </div>

                {/* Client */}
                <div className="app-modal__section">
                  <div className="app-modal__section-title">👤 Client</div>
                  <div className="row">
                    <div className="col-12 col-sm-6 app-modal__field">
                      <span className="app-modal__label">Name (as received from OM)</span>
                      <div className="app-modal__value">{selected.client_name || 'N/A'}</div>
                    </div>
                    <div className="col-12 col-sm-6 app-modal__field">
                      <span className="app-modal__label">Phone</span>
                      <div className="app-modal__value app-modal__value--link">{selected.phone_no || 'N/A'}</div>
                    </div>
                  </div>
                  {selected.client_id ? (
                    <div className="app-modal__small">
                      <span className="text-success fw-semibold">Linked to CRM client: </span>
                      <Link to={`/clients?search=${encodeURIComponent(selected.client?.id_no || linkedClientName(selected))}`} className="app-modal__link">
                        {linkedClientName(selected)}
                      </Link>
                      {selected.client?.id_no && <span className="text-muted"> · ID {selected.client.id_no}</span>}
                      <div className="app-modal__tiny mt-1">{matchLabel(selected.matched_by)}</div>
                    </div>
                  ) : (
                    <div className="app-modal__small text-muted">
                      Not linked to a CRM client — no client matched by phone and name, or by exact full name.
                    </div>
                  )}
                </div>

                {/* Policy */}
                <div className="row">
                  <div className="col-12 col-sm-6">
                    <div className="app-modal__field">
                      <span className="app-modal__label">Premium</span>
                      <div className="app-modal__value app-modal__value--strong app-modal__value--success">KES {formatCurrency(selected.premium)}</div>
                    </div>
                    <div className="app-modal__field">
                      <span className="app-modal__label">Frequency</span>
                      <div className="app-modal__value">{selected.premium_frequency || 'N/A'}</div>
                    </div>
                    <div className="app-modal__field">
                      <span className="app-modal__label">Payment Method</span>
                      <div className="app-modal__value">{selected.payment_method || 'N/A'}</div>
                    </div>
                    <div className="app-modal__field">
                      <span className="app-modal__label">Payment Start Date</span>
                      <div className="app-modal__value">{formatDate(selected.payment_start_date)}</div>
                    </div>
                  </div>
                  <div className="col-12 col-sm-6">
                    <div className="app-modal__field">
                      <span className="app-modal__label">Premium Arrears</span>
                      <div className={`app-modal__value app-modal__value--strong ${Number(selected.premium_arrears || 0) > 0 ? 'app-modal__value--danger' : ''}`}>
                        KES {formatCurrency(selected.premium_arrears)}
                      </div>
                    </div>
                    <div className="app-modal__field">
                      <span className="app-modal__label">Payment Position</span>
                      <div className="app-modal__value">KES {formatCurrency(selected.payment_position)}</div>
                    </div>
                    <div className="app-modal__field">
                      <span className="app-modal__label">Position for Reversal</span>
                      <div className="app-modal__value">KES {formatCurrency(selected.reversal_position)}</div>
                    </div>
                    <div className="app-modal__field">
                      <span className="app-modal__label">Last Updated</span>
                      <div className="app-modal__value">{formatDate(selected.updated_at)}</div>
                    </div>
                  </div>
                </div>

                {/* Agent */}
                <div className="app-modal__section">
                  <div className="app-modal__section-title">🧑‍💼 Old Mutual Agent</div>
                  <div className="row">
                    <div className="col-12 col-sm-6 app-modal__field">
                      <span className="app-modal__label">Agent</span>
                      <div className="app-modal__value">{selected.om_agent_name || 'N/A'}</div>
                    </div>
                    <div className="col-12 col-sm-6 app-modal__field">
                      <span className="app-modal__label">OM Agent Code</span>
                      <div className="app-modal__value">{selected.om_agent_code || 'N/A'}{selected.om_agent_status ? ` (${selected.om_agent_status})` : ''}</div>
                    </div>
                    {selected.manager_name && (
                      <div className="col-12 col-sm-6 app-modal__field">
                        <span className="app-modal__label">Manager</span>
                        <div className="app-modal__value">{selected.manager_name}</div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Change history */}
                <hr />
                <h6 className="mt-3 app-modal__heading">📋 Change History</h6>
                {loadingDetail ? (
                  <p className="text-muted app-modal__note">Loading...</p>
                ) : !selected.audits || selected.audits.length === 0 ? (
                  <p className="text-muted app-modal__note">No changes recorded since this policy was first imported.</p>
                ) : (
                  <div className="app-modal__list">
                    {selected.audits.map((a) => (
                      <div key={a.id} className="app-modal__list-item app-modal__list-item--history">
                        <div>
                          <span className="app-modal__value">{FIELD_LABELS[a.field] || a.field}:</span>
                          <span className="app-modal__change-old">{a.old_value ?? '—'}</span>
                          <span className="app-modal__change-arrow">→</span>
                          <span className="app-modal__change-new">{a.new_value ?? '—'}</span>
                        </div>
                        <div className="app-modal__tiny mt-1">{new Date(a.changed_at).toLocaleString()}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={closeView}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL – Upload OM report
          ===================================================================== */}
      {uploadOpen && (
        <div className="modal show d-block app-modal app-modal--md" tabIndex={-1} role="dialog">
          <div className="modal-dialog modal-dialog-centered" role="document">
            <div className="modal-content">
              <div className="modal-header app-modal__header app-modal__header--om">
                <h5 className="modal-title">
                  <Upload size={18} className="me-2" /> Upload OM Report
                </h5>
                <button type="button" className="btn-close" onClick={closeUpload} />
              </div>
              <div className="modal-body app-modal__body--padded">
                {!uploadResult ? (
                  <>
                    <p className="app-modal__note text-muted">
                      Upload an Old Mutual <strong>Premium Arrears Report</strong> (.xlsx).
                      Policies are matched by Contract ID: new contracts are added and existing ones are updated,
                      with changes kept in each policy's history.
                    </p>
                    {uploadError && <div className="alert alert-danger py-2 app-modal__note">{uploadError}</div>}
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      className="form-control"
                      disabled={uploading}
                      onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    />
                    {uploading && (
                      <div className="text-center mt-3">
                        <div className="spinner-border text-success" role="status">
                          <span className="visually-hidden">Importing...</span>
                        </div>
                        <p className="text-muted app-modal__note mt-2">Importing... this can take a minute for large reports.</p>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <h6 className="text-success mb-3">Import complete</h6>
                    <div className="row g-2 mb-3">
                      <div className="col-6 col-sm-4">
                        <div className="app-modal__stat app-modal__stat--green">
                          <div className="app-modal__stat-value app-modal__stat-value--green">{uploadResult.newPolicies}</div>
                          <div className="app-modal__stat-label">New</div>
                        </div>
                      </div>
                      <div className="col-6 col-sm-4">
                        <div className="app-modal__stat app-modal__stat--blue">
                          <div className="app-modal__stat-value app-modal__stat-value--blue">{uploadResult.updatedPolicies}</div>
                          <div className="app-modal__stat-label">Updated</div>
                        </div>
                      </div>
                      <div className="col-6 col-sm-4">
                        <div className="app-modal__stat">
                          <div className="app-modal__stat-value">{uploadResult.unchanged}</div>
                          <div className="app-modal__stat-label">Unchanged</div>
                        </div>
                      </div>
                      <div className="col-6 col-sm-6">
                        <div className="app-modal__stat app-modal__stat--green">
                          <div className="app-modal__stat-value app-modal__stat-value--green">{uploadResult.linked}</div>
                          <div className="app-modal__stat-label">Newly linked to clients</div>
                        </div>
                      </div>
                      <div className="col-12 col-sm-6">
                        <div className="app-modal__stat app-modal__stat--red">
                          <div className="app-modal__stat-value app-modal__stat-value--red">{uploadResult.skipped}</div>
                          <div className="app-modal__stat-label">Skipped</div>
                        </div>
                      </div>
                    </div>
                    {uploadResult.errors.length > 0 && (
                      <div className="app-modal__list">
                        {uploadResult.errors.slice(0, 20).map((e, i) => (
                          <div key={i} className="app-modal__list-item app-modal__tiny">{e}</div>
                        ))}
                        {uploadResult.errors.length > 20 && (
                          <div className="app-modal__tiny mt-1">…and {uploadResult.errors.length - 20} more</div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={closeUpload} disabled={uploading}>
                  {uploadResult ? 'Close' : 'Cancel'}
                </button>
                {!uploadResult && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleUpload}
                    disabled={uploading || !uploadFile}
                    style={{ backgroundColor: OM_GREEN, borderColor: OM_GREEN }}
                  >
                    {uploading ? 'Importing...' : 'Upload & Import'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default OmPolicies;
