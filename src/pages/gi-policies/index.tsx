import { useState, useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Table } from 'antd';
import { itemRender, onShowSizeChange } from '../paginationfunction';
import SidebarNav from '../sidebar';
import Header from '../header';
import { Eye, Search, X, Link2, Filter, FileText } from 'react-feather';
import { giService } from '../../services/gi';
import { useIsMobile } from '../../hooks/useIsMobile';
import { saveExcel } from '../../utils/saveExcel';

// ==========================================================================
// TYPES
// ==========================================================================

interface GiPolicy {
  id: string;
  business_type: 'RENEWAL' | 'NEW_BUSINESS';
  period_month: string | null;
  client_name: string;
  title: string | null;
  is_corporate: boolean;
  product: string | null;
  category: string | null;
  insurer: string | null;
  id_no: string | null;
  dob: string | null;
  email: string | null;
  phone_no: string | null;
  policy_date: string | null;
  premium: string | null;
  source_file: string | null;
  source_sheet: string | null;
  source_row: number | null;
  raw: Record<string, string | null> | null;
  client_id: string | null;
  matched_by: string | null;
  client?: { id: string; full_name: string | null; client_name: string | null; id_no: string | null } | null;
}

interface GiStats {
  total: number;
  renewals: number;
  newBusiness: number;
  linked: number;
  medical: number;
  totalPremium: number;
  renewalPremium: number;
  newBusinessPremium: number;
}

const GI_BLUE = '#0d6efd';
const MONTH_ORDER = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const EMPTY_FILTERS = { type: '', category: '', insurer: '', month: '', clientType: '', linked: '' };

const CATEGORY_CHIP: Record<string, string> = {
  Medical: 'chip--green',
  Motor: 'chip--blue',
  Travel: 'chip--orange',
  'Domestic & Property': 'chip--red',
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
  return isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
};

const typeLabel = (t: string) => (t === 'RENEWAL' ? 'Renewal' : 'New business');

const displayName = (p: GiPolicy) => `${p.title ? p.title + ' ' : ''}${p.client_name}`;

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
};

const getAvatarColor = (name: string) => ['#2c3e8f', '#6f42c1'][(name?.length || 0) % 2];

const linkedClientName = (p: GiPolicy) => p.client?.full_name || p.client?.client_name || '';

const matchLabel = (matchedBy: string | null) =>
  matchedBy === 'id'
    ? 'Matched by ID number.'
    : matchedBy === 'name_exact'
      ? 'Matched by exact full name.'
      : 'Matched by phone number and name.';

const optionsFor = (rows: GiPolicy[], pick: (r: GiPolicy) => string | null) => {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const v = pick(r);
    if (v) counts.set(v, (counts.get(v) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, count }));
};

// ==========================================================================
// COMPONENT
// ==========================================================================

const GiPolicies = () => {
  const isMobile = useIsMobile();
  const location = useLocation();

  const [data, setData] = useState<GiPolicy[]>([]);
  const [stats, setStats] = useState<GiStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Search is server-side; the other filters run on the loaded rows
  const [searchTerm, setSearchTerm] = useState(() => new URLSearchParams(location.search).get('search') || '');
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  const [selected, setSelected] = useState<GiPolicy | null>(null);

  const setFilter = (key: keyof typeof EMPTY_FILTERS, value: string) => setFilters((f) => ({ ...f, [key]: value }));
  const hasActiveFilters = () => !!(searchTerm.trim() || Object.values(filters).some(Boolean));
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
      const blob = await giService.exportGi(filteredData.map((g) => g.id));
      await saveExcel(blob, `gi_medical_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch {
      alert('Failed to download.');
    } finally {
      setDownloading(false);
    }
  };

  const loadPolicies = async () => {
    setLoading(true);
    setError('');
    try {
      const params: any = {};
      if (searchTerm.trim()) params.search = searchTerm.trim();
      const response = await giService.getGiPolicies(params);
      if (response.success) setData(response.data);
      else setError('Failed to load GI & Medical data');
    } catch (err: any) {
      setError(err.error || 'Failed to load GI & Medical data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    giService
      .getGiStats()
      .then((res) => res.success && setStats(res.data))
      .catch(() => undefined);
  }, []);

  // Debounced server-side search
  useEffect(() => {
    const t = setTimeout(loadPolicies, searchTerm ? 350 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm]);

  const categoryOptions = useMemo(() => optionsFor(data, (r) => r.category), [data]);
  const insurerOptions = useMemo(() => optionsFor(data, (r) => r.insurer), [data]);
  const monthOptions = useMemo(
    () =>
      optionsFor(data, (r) => r.period_month).sort(
        (a, b) => MONTH_ORDER.indexOf(a.value) - MONTH_ORDER.indexOf(b.value)
      ),
    [data]
  );

  const filteredData = useMemo(
    () =>
      data.filter((p) => {
        if (filters.type && p.business_type !== filters.type) return false;
        if (filters.category && p.category !== filters.category) return false;
        if (filters.insurer && p.insurer !== filters.insurer) return false;
        if (filters.month && p.period_month !== filters.month) return false;
        if (filters.clientType === 'corporate' && !p.is_corporate) return false;
        if (filters.clientType === 'individual' && p.is_corporate) return false;
        if (filters.linked === 'yes' && !p.client_id) return false;
        if (filters.linked === 'no' && p.client_id) return false;
        return true;
      }),
    [data, filters]
  );

  const shownPremium = useMemo(
    () => filteredData.reduce((sum, p) => sum + (Number(p.premium) || 0), 0),
    [filteredData]
  );

  // ==========================================================================
  // TABLE
  // ==========================================================================

  /** Filter dropdown look, same as the ABSA filter buttons; highlighted when set. */
  const filterStyle = (active: boolean) => ({
    fontSize: '12px', backgroundColor: active ? '#fff' : '#f8f9fa',
    border: `1px solid ${active ? '#0d6efd' : '#d1d5db'}`, borderRadius: '6px',
    padding: '4px 28px 4px 12px', color: '#333', width: 'auto',
    fontWeight: active ? 600 : 400,
  });

  const columns = [
    {
      title: 'Client',
      dataIndex: 'client_name',
      width: 280,
      render: (_: string, record: GiPolicy) => {
        const name = displayName(record);
        return (
          <div className="d-flex align-items-center justify-content-between w-100">
            <div className="cell-client">
              <span className="cell-avatar" style={{ backgroundColor: getAvatarColor(record.client_name) }}>
                {getInitials(record.client_name)}
              </span>
              <span className="cell-client-name">{name}</span>
              {record.is_corporate && <span className="chip chip--gray">Corporate</span>}
              {record.client_id && (
                <span className="text-success d-inline-flex" title={`Linked to CRM client: ${linkedClientName(record)}`}>
                  <Link2 size={12} />
                </span>
              )}
            </div>
            <button
              className="btn btn-sm btn-link p-1 text-muted"
              onClick={() => setSelected(record)}
              title="Quick View"
              style={{ textDecoration: 'none' }}
            >
              <Eye size={16} />
            </button>
          </div>
        );
      },
      sorter: (a: GiPolicy, b: GiPolicy) => a.client_name.localeCompare(b.client_name),
    },
    {
      title: 'Type',
      dataIndex: 'business_type',
      width: 120,
      render: (t: string) => (
        <span className={`chip ${t === 'RENEWAL' ? 'chip--blue' : 'chip--green'}`}>{typeLabel(t)}</span>
      ),
    },
    {
      title: 'Product',
      dataIndex: 'product',
      width: 220,
      render: (text: string | null, record: GiPolicy) => (
        <div className="cell-stack">
          <span className="cell-text-primary">{text || '—'}</span>
          {record.category && <span className={`chip ${CATEGORY_CHIP[record.category] || 'chip--gray'} align-self-start`}>{record.category}</span>}
        </div>
      ),
    },
    {
      title: 'Insurer',
      dataIndex: 'insurer',
      width: 130,
      render: (text: string | null) => <span className="cell-text-primary">{text || '—'}</span>,
      sorter: (a: GiPolicy, b: GiPolicy) => (a.insurer || '').localeCompare(b.insurer || ''),
    },
    {
      title: 'Month',
      dataIndex: 'period_month',
      width: 110,
      render: (text: string | null) => <span className="cell-text-primary">{text || '—'}</span>,
      sorter: (a: GiPolicy, b: GiPolicy) =>
        MONTH_ORDER.indexOf(a.period_month || '') - MONTH_ORDER.indexOf(b.period_month || ''),
    },
    {
      title: 'Date',
      dataIndex: 'policy_date',
      width: 120,
      render: (value: string | null) => <span className="cell-text-primary">{formatDate(value)}</span>,
      sorter: (a: GiPolicy, b: GiPolicy) =>
        new Date(a.policy_date || 0).getTime() - new Date(b.policy_date || 0).getTime(),
    },
    {
      title: 'Premium',
      dataIndex: 'premium',
      width: 130,
      align: 'right' as const,
      render: (value: any) =>
        value ? <span className="fw-semibold" style={{ color: GI_BLUE }}>KES {formatCurrency(value)}</span> : <span className="text-muted">—</span>,
      sorter: (a: GiPolicy, b: GiPolicy) => Number(a.premium || 0) - Number(b.premium || 0),
    },
    {
      title: 'ID No',
      dataIndex: 'id_no',
      width: 120,
      render: (text: string | null) => <span className="cell-text-primary">{text || '—'}</span>,
    },
    {
      title: 'Action',
      key: 'action',
      width: 70,
      fixed: 'right' as const,
      align: 'center' as const,
      render: (_: any, record: GiPolicy) => (
        <button className="btn-icon btn-icon--success" onClick={() => setSelected(record)} title="View">
          <Eye size={13} />
        </button>
      ),
    },
  ];

  const rowClassName = (_record: any, index: number) => (index % 2 === 0 ? 'table-row-even' : 'table-row-odd');

  // ==========================================================================
  // RENDER
  // ==========================================================================

  return (
    <>
      <Header />
      <SidebarNav />

      <div className="page-wrapper">
        <div className="content container-fluid">
          <div className="page-header">
            <div className="row">
              <div className="col-sm-12">
                <h3 className="page-title">GI & Medical Policies</h3>
                <ul className="breadcrumb">
                  <li className="breadcrumb-item">
                    <Link to="/admin-dashboard">Dashboard</Link>
                  </li>
                  <li className="breadcrumb-item active">GI & Medical</li>
                </ul>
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
                      <h5 className="card-title mb-0">Renewals & New Business</h5>
                      <div className="d-flex align-items-center flex-wrap gap-3 mt-1">
                        <span>
                          <span className="fw-bold fs-5" style={{ color: GI_BLUE }}>{filteredData.length}</span>
                          <span className="text-muted ms-1 small">{hasActiveFilters() ? 'Shown' : 'Total'}</span>
                        </span>
                        <span className="small">
                          <span className="fw-semibold" style={{ color: GI_BLUE }}>KES {formatCurrency(shownPremium)}</span>{' '}
                          <span className="text-muted">premium</span>
                        </span>
                        {stats && (
                          <>
                            <span className="small"><span className="fw-semibold">{stats.renewals}</span> <span className="text-muted">Renewals</span></span>
                            <span className="small"><span className="fw-semibold">{stats.newBusiness}</span> <span className="text-muted">New business</span></span>
                            <span className="small"><span className="fw-semibold text-success">{stats.linked}</span> <span className="text-muted">Linked to clients</span></span>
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
                            backgroundColor: showFilters || activeFilterCount > 0 ? '#0d6efd' : '#f1f3f5',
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
                          <select className="form-select form-select-sm" style={filterStyle(!!filters.type)} value={filters.type} onChange={(e) => setFilter('type', e.target.value)}>
                            <option value="">Renewals & new business</option>
                            <option value="RENEWAL">Renewals</option>
                            <option value="NEW_BUSINESS">New business</option>
                          </select>
                          <select className="form-select form-select-sm" style={filterStyle(!!filters.category)} value={filters.category} onChange={(e) => setFilter('category', e.target.value)}>
                            <option value="">All categories</option>
                            {categoryOptions.map((o) => (
                              <option key={o.value} value={o.value}>{o.value} ({o.count})</option>
                            ))}
                          </select>
                          <select className="form-select form-select-sm" style={filterStyle(!!filters.insurer)} value={filters.insurer} onChange={(e) => setFilter('insurer', e.target.value)}>
                            <option value="">All insurers</option>
                            {insurerOptions.map((o) => (
                              <option key={o.value} value={o.value}>{o.value} ({o.count})</option>
                            ))}
                          </select>
                          <select className="form-select form-select-sm" style={filterStyle(!!filters.month)} value={filters.month} onChange={(e) => setFilter('month', e.target.value)}>
                            <option value="">All months</option>
                            {monthOptions.map((o) => (
                              <option key={o.value} value={o.value}>{o.value} ({o.count})</option>
                            ))}
                          </select>
                          <select className="form-select form-select-sm" style={filterStyle(!!filters.clientType)} value={filters.clientType} onChange={(e) => setFilter('clientType', e.target.value)}>
                            <option value="">Individuals & corporates</option>
                            <option value="individual">Individuals</option>
                            <option value="corporate">Corporates</option>
                          </select>
                          <select className="form-select form-select-sm" style={filterStyle(!!filters.linked)} value={filters.linked} onChange={(e) => setFilter('linked', e.target.value)}>
                            <option value="">Linked & not linked</option>
                            <option value="yes">Linked to client</option>
                            <option value="no">Not linked</option>
                          </select>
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
                      {!loading && filteredData.length === 0 && <div className="m-card__empty">No GI & Medical entries found</div>}
                      {!loading &&
                        filteredData.map((p) => (
                          <div key={p.id} className="m-card" onClick={() => setSelected(p)}>
                            <div className="m-card__top">
                              <span className={`chip ${p.business_type === 'RENEWAL' ? 'chip--blue' : 'chip--green'}`}>
                                {typeLabel(p.business_type)}
                              </span>
                              <div className="d-flex align-items-center gap-2">
                                <span className="cell-text-muted">{p.period_month || ''}</span>
                                <button
                                  className="btn btn-sm btn-link p-0 text-muted"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelected(p);
                                  }}
                                  title="View"
                                >
                                  <Eye size={16} />
                                </button>
                              </div>
                            </div>
                            <div className="m-card__client">
                              <div className="cell-stack">
                                <span className="m-card__client-name">{displayName(p)}</span>
                                <span className={`cell-text-muted ${p.client_id ? 'text-success' : ''}`}>
                                  {p.client_id ? `Linked: ${linkedClientName(p)}` : 'Not linked'}
                                </span>
                              </div>
                            </div>
                            <div className="m-card__meta">
                              <span className="cell-text-muted">
                                {p.product || '—'} · {p.insurer || '—'}
                              </span>
                              <span className="m-card__premium" style={{ color: GI_BLUE }}>
                                {p.premium ? `KES ${formatCurrency(p.premium)}` : '—'}
                              </span>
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
                          showTotal: (total, range) => `Showing ${range[0]} to ${range[1]} of ${total} entries`,
                          showSizeChanger: true,
                          onShowSizeChange: onShowSizeChange,
                          itemRender: itemRender,
                          defaultPageSize: 25,
                        }}
                        columns={columns}
                        dataSource={filteredData}
                        rowKey={(record) => record.id}
                        locale={{ emptyText: 'No GI & Medical entries found' }}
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
        .ant-table-tbody > tr.table-row-odd:hover > td:first-child { border-left-color: ${GI_BLUE}; }
      `}</style>

      {/* =====================================================================
          MODAL – View GI & Medical entry
          ===================================================================== */}
      {selected && (
        <div className="modal show d-block app-modal app-modal--lg" tabIndex={-1} role="dialog">
          <div className="modal-dialog modal-dialog-centered" role="document">
            <div className="modal-content">
              <div className="modal-header app-modal__header">
                <h5 className="modal-title">GI & Medical — {typeLabel(selected.business_type)}</h5>
                <button type="button" className="btn-close" onClick={() => setSelected(null)} />
              </div>
              <div className="modal-body">
                <div className="app-modal__hero d-block">
                  <div className="row">
                    <div className="col-12 col-sm-8">
                      <h5 className="app-modal__hero-title">{displayName(selected)}</h5>
                      <div className="app-modal__hero-sub">
                        {selected.product || '—'} · {selected.insurer || '—'}
                      </div>
                      <div className="app-modal__hero-meta">
                        {selected.period_month || '—'} · {selected.is_corporate ? 'Corporate' : 'Individual'}
                      </div>
                    </div>
                    <div className="col-12 col-sm-4 text-sm-end mt-2 mt-sm-0">
                      <div className="app-modal__value app-modal__value--strong app-modal__value--link">
                        {selected.premium ? `KES ${formatCurrency(selected.premium)}` : 'No premium'}
                      </div>
                      {selected.category && <span className={`chip ${CATEGORY_CHIP[selected.category] || 'chip--gray'}`}>{selected.category}</span>}
                    </div>
                  </div>
                </div>

                <div className="row">
                  <div className="col-12 col-sm-6">
                    <div className="app-modal__field">
                      <span className="app-modal__label">ID Number</span>
                      <div className="app-modal__value">{selected.id_no || 'N/A'}</div>
                    </div>
                    <div className="app-modal__field">
                      <span className="app-modal__label">Date of Birth</span>
                      <div className="app-modal__value app-modal__value--accent">{formatDate(selected.dob)}</div>
                    </div>
                    <div className="app-modal__field">
                      <span className="app-modal__label">Policy Date</span>
                      <div className="app-modal__value">{formatDate(selected.policy_date)}</div>
                    </div>
                  </div>
                  <div className="col-12 col-sm-6">
                    <div className="app-modal__field">
                      <span className="app-modal__label">Phone</span>
                      <div className="app-modal__value app-modal__value--link">{selected.phone_no || 'N/A'}</div>
                    </div>
                    <div className="app-modal__field">
                      <span className="app-modal__label">Email</span>
                      <div className="app-modal__value">{selected.email || 'N/A'}</div>
                    </div>
                  </div>
                </div>

                {/* CRM client link */}
                <div className="app-modal__section">
                  <div className="app-modal__section-title">👤 CRM Client</div>
                  {selected.client_id ? (
                    <div className="app-modal__small">
                      <span className="text-success fw-semibold">Linked to: </span>
                      <Link
                        to={`/clients?search=${encodeURIComponent(selected.client?.id_no || linkedClientName(selected))}`}
                        className="app-modal__link"
                      >
                        {linkedClientName(selected)}
                      </Link>
                      {selected.client?.id_no && <span className="text-muted"> · ID {selected.client.id_no}</span>}
                      <div className="app-modal__tiny mt-1">{matchLabel(selected.matched_by)}</div>
                    </div>
                  ) : (
                    <div className="app-modal__small text-muted">
                      Not linked — no CRM client matched by ID number, phone and name, or exact full name.
                    </div>
                  )}
                </div>

                {/* Original row */}
                {selected.raw && (
                  <>
                    <h6 className="mt-3 app-modal__heading">📄 As typed in the sheet</h6>
                    <div className="app-modal__section mb-0">
                      <div className="row">
                        {Object.entries(selected.raw)
                          .filter(([, v]) => v)
                          .map(([k, v]) => (
                            <div key={k} className="col-12 col-sm-6 app-modal__field">
                              <span className="app-modal__label">{k}</span>
                              <div className="app-modal__value app-modal__small">{v}</div>
                            </div>
                          ))}
                      </div>
                      <div className="app-modal__tiny">
                        {selected.source_file} · {selected.source_sheet} · row {selected.source_row}
                      </div>
                    </div>
                  </>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setSelected(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default GiPolicies;
