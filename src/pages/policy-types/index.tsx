import { useState, useEffect } from 'react';
import { Table } from "antd";
import "bootstrap/dist/css/bootstrap.css";
import "bootstrap-daterangepicker/daterangepicker.css";
import { itemRender, onShowSizeChange } from "../paginationfunction";
import SidebarNav from "../sidebar";
import { Link } from "react-router-dom";
import Header from "../header";
import { Search, FileText, CheckCircle, XCircle, Eye} from 'react-feather';
import { policyService } from '../../services/policy';
import { omService } from '../../services/om';
import { giService } from '../../services/gi';
import { mmfService } from '../../services/mmf';
import { all_routes } from '../../routes/all_routes';
import { useIsMobile } from '../../hooks/useIsMobile';

type Provider = 'ABSA' | 'Old Mutual' | 'GI & Medical' | 'MMF';

/** One entry shown in the details modal, whatever the source. */
interface ProductItem {
  ref: string;
  name: string;
  status: string;
  tone: 'success' | 'warning' | 'danger' | 'secondary';
  premium: number | null;
}

interface PolicyType {
  key: string;
  product_type: string;
  provider: Provider;
  count: number;
  total_premium: number | null;   // null = not applicable (MMF)
  finalised_count: number | null; // null = not applicable for this provider
  active_count: number | null;
  cancelled_count: number | null;
  insurers?: string;              // GI: insurers breakdown
  link?: string;                  // page holding the full list
  policies: ProductItem[];
}

const PROVIDER_STYLE: Record<Provider, { color: string; bg: string }> = {
  'ABSA':         { color: '#c70e2a', bg: '#fdf0f2' },
  'Old Mutual':   { color: '#2a9d36', bg: '#eaf7ed' },
  'GI & Medical': { color: '#0d6efd', bg: '#dbeafe' },
  'MMF':          { color: '#6f42c1', bg: '#f0e9fb' },
};

const PROVIDERS: Provider[] = ['ABSA', 'Old Mutual', 'GI & Medical', 'MMF'];

/** OM premium is per instalment; annualise it so totals compare with ABSA's annualised premium. */
const annualise = (premium: any, frequency: string | null) => {
  const n = Number(premium) || 0;
  const f = (frequency || '').toUpperCase();
  if (f.includes('MONTH')) return n * 12;
  if (f.includes('QUARTER')) return n * 4;
  if (f.includes('HALF')) return n * 2;
  return n; // YEARLY, SINGLE, unknown
};

/** "ENDOWMENT PLAN" -> "Endowment Plan" */
const titleCase = (t: string) => t.toLowerCase().replace(/(^|[\s(\-/])\S/g, (c) => c.toUpperCase());

const GI_CATEGORY_LABEL: Record<string, string> = {
  'Medical': 'Medical Insurance',
  'Motor': 'Motor Insurance',
  'Travel': 'Travel Insurance',
  'Domestic & Property': 'Domestic & Property Insurance',
  'Other': 'Other General Insurance',
};

// Map product types to icons and colors
const productTypeConfig: { [key: string]: { icon: string; color: string; image: string } } = {
  'Education Policy': {
    icon: '🎓',
    color: '#2a9d36',
    image: 'education'
  },
  'Endowment Policy': {
    icon: '💰',
    color: '#c70e2a',
    image: 'endowment'
  },
  'Life Policy': {
    icon: '❤️',
    color: '#dc3545',
    image: 'life'
  },
  'Health Policy': {
    icon: '🏥',
    color: '#17a2b8',
    image: 'health'
  },
  'Motor Policy': {
    icon: '🚗',
    color: '#fd7e14',
    image: 'motor'
  },
  'Home Policy': {
    icon: '🏠',
    color: '#6f42c1',
    image: 'home'
  },
  'Business Policy': {
    icon: '🏢',
    color: '#2c3e8f',
    image: 'business'
  },
  'Travel Policy': {
    icon: '✈️',
    color: '#20c997',
    image: 'travel'
  },
  'Money Market Fund': { icon: '📈', color: '#6f42c1', image: 'mmf' },
  'Medical Insurance': { icon: '🏥', color: '#17a2b8', image: 'health' },
  'Motor Insurance': { icon: '🚗', color: '#fd7e14', image: 'motor' },
  'Travel Insurance': { icon: '✈️', color: '#20c997', image: 'travel' },
  'Domestic & Property Insurance': { icon: '🏠', color: '#6f42c1', image: 'home' },
  'Other General Insurance': { icon: '🛡️', color: '#475569', image: 'default' },
};

// Default config for unknown types
const defaultConfig = {
  icon: '📋',
  color: '#6c757d',
  image: 'default'
};

const AdminPolicyTypes = () => {
  const isMobile = useIsMobile();
  const [data, setData] = useState<PolicyType[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [providerFilter, setProviderFilter] = useState<'' | Provider>('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedType, setSelectedType] = useState<PolicyType | null>(null);

  // ============ HELPERS ============

  const formatCurrency = (value: any) => {
    if (!value && value !== 0) return '0';
    const num = Number(value);
    if (isNaN(num)) return '0';
    return num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  };

  const getProductTypeConfig = (type: string, provider?: Provider) => {
    if (productTypeConfig[type]) return productTypeConfig[type];
    const t = (type || '').toUpperCase();
    if (provider === 'Old Mutual') {
      if (/EDUC|SCHOOL|FUTURE/.test(t)) return productTypeConfig['Education Policy'];
      if (/ENDOW|SAVING|INVEST/.test(t)) return productTypeConfig['Endowment Policy'];
      if (/LIFE|FUNERAL|LAST|PROTECT/.test(t)) return productTypeConfig['Life Policy'];
      return { ...defaultConfig, color: '#2a9d36' };
    }
    return defaultConfig;
  };

  const ProviderChip = ({ provider }: { provider: Provider }) => (
    <span
      className="chip"
      style={{ color: PROVIDER_STYLE[provider].color, backgroundColor: PROVIDER_STYLE[provider].bg }}
    >
      {provider}
    </span>
  );

  /** Count cell: shows "—" where the measure doesn't apply to the provider. */
  const naCell = <span style={{ color: '#bbb' }}>—</span>;

  // ============ HANDLERS ============

  const loadPolicyTypes = async () => {
    setLoading(true);
    setError('');
    try {
      // ABSA is the core list; the other sources are added when they load.
      const [absaRes, omRes, giRes, mmfRes] = await Promise.all([
        policyService.getPolicies(),
        omService.getOmPolicies().catch(() => null),
        giService.getGiPolicies().catch(() => null),
        mmfService.getMmfStats().catch(() => null),
      ]);
      if (!absaRes?.success) {
        setError('Failed to load policy types');
        return;
      }

      const rows: PolicyType[] = [];

      // ---- ABSA: group by product_type ----
      const absaMap = new Map<string, PolicyType>();
      absaRes.data.forEach((policy: any) => {
        const type = policy.product_type || 'Uncategorized';
        if (!absaMap.has(type)) {
          absaMap.set(type, {
            key: `absa:${type}`, product_type: type, provider: 'ABSA', count: 0, total_premium: 0,
            finalised_count: 0, active_count: 0, cancelled_count: 0,
            link: all_routes.adminAppointmentList, policies: [],
          });
        }
        const entry = absaMap.get(type)!;
        const status = (policy.policy_status || '').toLowerCase();
        entry.count++;
        entry.total_premium! += Number(policy.annualised_premium) || 0;
        entry.policies.push({
          ref: policy.policy_number || '—',
          name: policy.client_name || 'N/A',
          status: policy.policy_status || 'N/A',
          tone: status.includes('unfinalised') ? 'warning'
            : status.includes('finalised') ? 'success'
            : status.includes('cancelled') ? 'danger' : 'secondary',
          premium: Number(policy.annualised_premium) || 0,
        });
        if (status.includes('finalised')) entry.finalised_count!++;
        else if (status.includes('active')) entry.active_count!++;
        else if (status.includes('cancelled')) entry.cancelled_count!++;
      });
      rows.push(...absaMap.values());

      // ---- Old Mutual: group by contract type (product) ----
      if (omRes?.success) {
        const omMap = new Map<string, PolicyType>();
        omRes.data.forEach((p: any) => {
          const raw = (p.contract_type || 'Uncategorized').trim();
          const type = titleCase(raw);
          if (!omMap.has(type)) {
            omMap.set(type, {
              key: `om:${type}`, product_type: type, provider: 'Old Mutual', count: 0, total_premium: 0,
              finalised_count: null, active_count: 0, cancelled_count: 0,
              link: all_routes.omPolicies, policies: [],
            });
          }
          const entry = omMap.get(type)!;
          const active = p.payment_status === 'ACTIVE';
          const cancelled = (p.status_reason || '').toUpperCase().startsWith('CANCELLED');
          entry.count++;
          entry.total_premium! += annualise(p.premium, p.premium_frequency);
          if (active) entry.active_count!++;
          if (cancelled) entry.cancelled_count!++;
          entry.policies.push({
            ref: p.contract_id,
            name: p.client_name || 'N/A',
            status: titleCase((p.status_reason || p.payment_status || 'N/A').replace(/-/g, ' ')),
            tone: active ? 'success' : cancelled ? 'danger' : 'secondary',
            premium: Number(p.premium) || 0,
          });
        });
        rows.push(...omMap.values());
      }

      // ---- GI & Medical: group by category (product names in the sheet are free text) ----
      if (giRes?.success) {
        const giMap = new Map<string, PolicyType & { _insurers: Map<string, number> }>();
        giRes.data.forEach((g: any) => {
          const type = GI_CATEGORY_LABEL[g.category] || 'Other General Insurance';
          if (!giMap.has(type)) {
            giMap.set(type, {
              key: `gi:${type}`, product_type: type, provider: 'GI & Medical', count: 0, total_premium: 0,
              finalised_count: null, active_count: null, cancelled_count: null,
              link: all_routes.giPolicies, policies: [], _insurers: new Map(),
            });
          }
          const entry = giMap.get(type)!;
          entry.count++;
          entry.total_premium! += Number(g.premium) || 0;
          const insurer = g.insurer ? titleCase(g.insurer) : 'Unknown';
          entry._insurers.set(insurer, (entry._insurers.get(insurer) || 0) + 1);
          entry.policies.push({
            ref: g.product ? titleCase(g.product) : '—',
            name: `${g.title ? g.title + ' ' : ''}${g.client_name}`,
            status: g.business_type === 'RENEWAL' ? 'Renewal' : 'New business',
            tone: g.business_type === 'RENEWAL' ? 'secondary' : 'success',
            premium: g.premium !== null && g.premium !== undefined ? Number(g.premium) : null,
          });
        });
        giMap.forEach(({ _insurers, ...entry }) => {
          entry.insurers = [..._insurers].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} ${c}`).join(' · ');
          rows.push(entry);
        });
      }

      // ---- MMF: one product, counted in accounts ----
      if (mmfRes?.success) {
        rows.push({
          key: 'mmf', product_type: 'Money Market Fund', provider: 'MMF',
          count: Number(mmfRes.data.accounts) || 0, total_premium: null,
          finalised_count: null, active_count: null, cancelled_count: null,
          link: all_routes.adminMmf, policies: [],
        });
      }

      // ABSA first (as before), then the other providers; each by size.
      rows.sort((a, b) =>
        PROVIDERS.indexOf(a.provider) - PROVIDERS.indexOf(b.provider) || b.count - a.count);
      setData(rows);
    } catch (err: any) {
      setError(err.error || 'Failed to load policy types');
      console.error('Error loading policy types:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPolicyTypes();
  }, []);

  const openModal = (type: PolicyType) => {
    setSelectedType(type);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setSelectedType(null);
  };

  // ===== FILTERED DATA =====
  const getFilteredData = () => {
    let filtered = providerFilter ? data.filter((d) => d.provider === providerFilter) : data;

    if (searchTerm) {
      const tokens = searchTerm
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length > 0);

      filtered = filtered.filter((item) =>
        tokens.every((token) =>
          `${item.product_type} ${item.provider}`.toLowerCase().includes(token)
        )
      );
    }

    return filtered;
  };
  const filteredData = getFilteredData();

  // ============ TABLE COLUMNS ============

  const columns = [
    {
      title: "#",
      dataIndex: "product_type",
      width: 60,
      render: (_: any, __: any, index: number) => (
        <span style={{ color: '#999', fontSize: '14px', fontWeight: '500' }}>
          {index + 1}
        </span>
      ),
    },
        {
      title: "Policy Type",
      dataIndex: "product_type",
      width: 300, 
      render: (text: string, record: PolicyType) => {
        const config = getProductTypeConfig(text, record.provider);
        return (
          <div className="d-flex align-items-center justify-content-between w-100 pe-2">
            <div className="d-flex align-items-center">
              <span 
                className="avatar me-3 rounded-circle d-inline-flex align-items-center justify-content-center"
                style={{
                  width: '40px',
                  height: '40px',
                  minWidth: '40px',
                  minHeight: '40px',
                  backgroundColor: config.color + '20',
                  color: config.color,
                  fontSize: '20px',
                  borderRadius: '50%',
                  flexShrink: 0
                }}
              >
                {config.icon}
              </span>
              <div className="d-flex flex-column align-items-start gap-1">
                <span style={{ fontWeight: '500', fontSize: '14px' }}>{text || 'Uncategorized'}</span>
                <ProviderChip provider={record.provider} />
              </div>
            </div>
            
            <button
              className="btn btn-sm btn-link p-1 text-muted"
              onClick={() => openModal(record)}
              title="View Details"
              style={{ textDecoration: 'none' }}
            >
              <Eye size={18} />
            </button>
          </div>
        );
      },
      sorter: (a: any, b: any) => (a.product_type || '').localeCompare(b.product_type || ''),
    },
    {
      title: "Policies / Accounts",
      dataIndex: "count",
      width: 100,
      align: 'center' as const,
      render: (count: number) => (
        <span style={{ 
          fontWeight: '600', 
          fontSize: '16px',
          color: '#2c3e8f',
          backgroundColor: '#d8ddf3',
          padding: '2px 12px',
          borderRadius: '12px',
          display: 'inline-block'
        }}>
          {count || 0}
        </span>
      ),
      sorter: (a: any, b: any) => (a.count || 0) - (b.count || 0),
    },
    {
      title: "Total Premium",
      dataIndex: "total_premium",
      width: 150,
      align: 'right' as const,
      render: (value: number | null) => value === null ? naCell : (
        <span style={{ fontWeight: '600', color: '#2a9d36', fontSize: '14px' }}>
          KES {formatCurrency(value)}
        </span>
      ),
      sorter: (a: any, b: any) => (a.total_premium || 0) - (b.total_premium || 0),
    },
    {
      title: "Finalised",
      dataIndex: "finalised_count",
      width: 100,
      align: 'center' as const,
      render: (count: number | null) => count === null ? naCell : (
        <span style={{ 
          fontWeight: '500', 
          fontSize: '13px',
          color: count > 0 ? '#2a9d36' : '#999',
          backgroundColor: count > 0 ? '#e8f5e9' : '#f5f5f5',
          padding: '2px 10px',
          borderRadius: '12px',
          display: 'inline-block'
        }}>
          <CheckCircle size={12} className="me-1" />
          {count || 0}
        </span>
      ),
      sorter: (a: any, b: any) => (a.finalised_count || 0) - (b.finalised_count || 0),
    },
    {
      title: "Active",
      dataIndex: "active_count",
      width: 100,
      align: 'center' as const,
      render: (count: number | null) => count === null ? naCell : (
        <span style={{ 
          fontWeight: '500', 
          fontSize: '13px',
          color: count > 0 ? '#0d6efd' : '#999',
          backgroundColor: count > 0 ? '#cfe2ff' : '#f5f5f5',
          padding: '2px 10px',
          borderRadius: '12px',
          display: 'inline-block'
        }}>
          <FileText size={12} className="me-1" />
          {count || 0}
        </span>
      ),
      sorter: (a: any, b: any) => (a.active_count || 0) - (b.active_count || 0),
    },
    {
      title: "Cancelled",
      dataIndex: "cancelled_count",
      width: 100,
      align: 'center' as const,
      render: (count: number | null) => count === null ? naCell : (
        <span style={{ 
          fontWeight: '500', 
          fontSize: '13px',
          color: count > 0 ? '#c70e2a' : '#999',
          backgroundColor: count > 0 ? '#fde8ea' : '#f5f5f5',
          padding: '2px 10px',
          borderRadius: '12px',
          display: 'inline-block'
        }}>
          <XCircle size={12} className="me-1" />
          {count || 0}
        </span>
      ),
      sorter: (a: any, b: any) => (a.cancelled_count || 0) - (b.cancelled_count || 0),
    },
    {
      title: "",
      dataIndex: "",
      width: 80,
      className: "text-end",
      render: (_: any, record: PolicyType) => (
        <div className="text-end">
          <button
            className="btn btn-sm me-1"
            onClick={() => openModal(record)}
            title="View Details"
            style={{ backgroundColor: '#2a9d36', color: '#fff', border: 'none', padding: '2px 6px', borderRadius: '4px' }}
          >
            <Eye size={13} />
          </button>
        </div>
      ),
    },
  ];

  // ============ MODAL CONTENT ============

  const getModalContent = () => {
    if (!selectedType) return { title: '', body: null, footer: null };

    const config = getProductTypeConfig(selectedType.product_type, selectedType.provider);
    const hasPolicies = selectedType.policies.length > 0;
    const recentPolicies = hasPolicies ? selectedType.policies.slice(0, 10) : [];

    return {
      title: 'Policy Type Details',
      body: (
        <div>
          {/* Header */}
          <div className="app-modal__hero" style={{ borderLeftColor: config.color }}>
            <span
              className="app-modal__avatar"
              style={{ backgroundColor: config.color + '20', color: config.color, fontSize: '28px' }}
            >
              {config.icon}
            </span>
            <div className="app-modal__shrink">
              <h5 className="app-modal__hero-title">
                {selectedType.product_type || 'Uncategorized'}
              </h5>
              <div className="app-modal__hero-sub">
                {selectedType.provider === 'MMF'
                  ? `${selectedType.count} accounts`
                  : `${selectedType.count} policies · KES ${formatCurrency(selectedType.total_premium)} total premium`}
              </div>
              <div className="mt-1"><ProviderChip provider={selectedType.provider} /></div>
            </div>
          </div>

          {/* Stats Grid — only the measures that apply to this provider */}
          {(() => {
            const tiles = [
              { label: 'Finalised', value: selectedType.finalised_count, tone: 'green' },
              { label: 'Active', value: selectedType.active_count, tone: 'blue' },
              { label: 'Cancelled', value: selectedType.cancelled_count, tone: 'red' },
            ].filter((t) => t.value !== null);
            if (tiles.length === 0) return null;
            return (
              <div className="row g-2">
                {tiles.map((t) => (
                  <div key={t.label} className={tiles.length === 3 ? 'col-4' : 'col-6'}>
                    <div className={`app-modal__stat app-modal__stat--${t.tone}`}>
                      <div className={`app-modal__stat-value app-modal__stat-value--${t.tone}`}>{t.value || 0}</div>
                      <div className="app-modal__stat-label">{t.label}</div>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}

          {selectedType.insurers && (
            <div className="app-modal__small text-muted mt-2">
              <strong>Insurers:</strong> {selectedType.insurers}
            </div>
          )}

          {/* Recent Policies */}
          {hasPolicies && (
            <>
              <hr />
              <h6 className="mt-3 app-modal__heading">
                <FileText size={14} className="me-1" /> {selectedType.provider === 'GI & Medical' ? 'Entries' : 'Recent Policies'}
              </h6>
              <div className="app-modal__list">
                {recentPolicies.map((policy: ProductItem, idx: number) => (
                  <div key={idx} className="app-modal__list-item">
                    <div className="app-modal__shrink">
                      <span className="fw-medium">{policy.ref}</span>
                      <span className="text-muted app-modal__tiny ms-2">
                        {policy.name}
                      </span>
                    </div>
                    <div>
                      <span className={`badge bg-${policy.tone}${policy.tone === 'warning' ? ' text-dark' : ''}`}>
                        {policy.status}
                      </span>
                      <span className="ms-2 app-modal__small app-modal__value--success">
                        {policy.premium === null ? '—' : `KES ${formatCurrency(policy.premium)}`}
                      </span>
                    </div>
                  </div>
                ))}
                {selectedType.policies.length > 10 && (
                  <p className="text-muted app-modal__small mt-1">
                    ... and {selectedType.policies.length - 10} more policies
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      ),
      footer: (
        <div className="modal-footer">
          {selectedType.link && (
            <Link to={selectedType.link} className="btn btn-primary" style={{ backgroundColor: '#2a9d36', borderColor: '#2a9d36' }}>
              Open {selectedType.provider === 'ABSA' ? 'ABSA policies' : selectedType.provider === 'MMF' ? 'MMF accounts' : `${selectedType.provider} page`}
            </Link>
          )}
          <button type="button" className="btn btn-secondary" onClick={closeModal}>Close</button>
        </div>
      ),
    };
  };

  const modalContent = getModalContent();

  const rowClassName = (_record: any, index: number) => {
    return index % 2 === 0 ? 'table-row-even' : 'table-row-odd';
  };

  return (
    <>
      <Header />
      <SidebarNav />
      <div className="page-wrapper">
        <div className="content container-fluid">
          <div className="page-header">
            <div className="row">
              <div className="col-sm-7">
                <h3 className="page-title">Policy Types</h3>
                <ul className="breadcrumb">
                  <li className="breadcrumb-item">
                    <Link to="/admin-dashboard">Dashboard</Link>
                  </li>
                  <li className="breadcrumb-item active">Policy Types</li>
                </ul>
              </div>
              <div className="col-sm-5 text-end">
                <button
                  className="btn btn-primary"
                  style={{ backgroundColor: '#2a9d36', borderColor: '#2a9d36' }}
                  disabled
                >
                  Add Policy Type
                </button>
                <span className="text-muted ms-2" style={{ fontSize: '11px' }}>(Coming soon)</span>
              </div>
            </div>
          </div>

          {error && <div className="alert alert-danger">{error}</div>}

          <div className="row">
            <div className="col-sm-12">
              <div className="card">
                <div className="card-header">
                  <div className="row align-items-center">
                    <div className="col">
                      <h5 className="card-title mb-0">All Policy Types</h5>
                      <p className="text-muted mb-0">
                        Total: <strong className="text-dark">{filteredData.length}</strong> policy types
                      </p>
                    </div>
                    <div className="col-auto d-flex gap-2 flex-wrap">
                      <select
                        className="form-select form-select-sm"
                        style={{ width: '150px' }}
                        value={providerFilter}
                        onChange={(e) => setProviderFilter(e.target.value as '' | Provider)}
                      >
                        <option value="">All providers</option>
                        {PROVIDERS.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                      <div className="input-group input-group-sm" style={{ width: '200px' }}>
                        <span className="input-group-text bg-white">
                          <Search size={14} className="text-muted" />
                        </span>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="Search types..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                </div>
                                <div className="card-body">
                  {isMobile ? (
                    <div className="m-card-list">
                      {loading && <div className="m-card__empty">Loading…</div>}
                      {!loading && filteredData.length === 0 && (
                        <div className="m-card__empty">No policy types found</div>
                      )}

                      {!loading && filteredData.map((item) => {
                        const config = getProductTypeConfig(item.product_type, item.provider);
                        return (
                          <div
                            key={item.key}
                            className="m-card"
                            onClick={() => openModal(item)}
                          >
                            {/* Row 1: Icon + Name + Eye */}
                            <div className="m-card__top">
                              <span className="m-card__ref" style={{ color: config.color }}>
                                <span style={{ fontSize: '16px', marginRight: '6px' }}>{config.icon}</span>
                                {item.product_type || 'Uncategorized'}
                                <span className="ms-2"><ProviderChip provider={item.provider} /></span>
                              </span>
                              <button
                                className="btn btn-sm btn-link p-0 text-muted"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openModal(item);
                                }}
                              >
                                <Eye size={16} />
                              </button>
                            </div>

                            {/* Row 2: Policies + Premium */}
                            <div className="m-card__meta" style={{ paddingBottom: '8px' }}>
                              <span style={{ fontSize: '13px', fontWeight: '500' }}>
                                {item.count} {item.provider === 'MMF' ? 'Accounts' : 'Policies'}
                              </span>
                              <span className="m-card__premium">
                                {item.total_premium === null ? '' : `KES ${formatCurrency(item.total_premium)}`}
                              </span>
                            </div>

                            {/* Row 3: Status pills */}
                            <div className="d-flex gap-2 flex-wrap pt-2" style={{ borderTop: '1px solid #f1f3f5' }}>
                              {(item.finalised_count || 0) > 0 && (
                                <span className="badge" style={{ backgroundColor: '#e8f5e9', color: '#2a9d36', padding: '4px 8px', fontSize: '11px' }}>
                                  <CheckCircle size={10} className="me-1" /> {item.finalised_count} Finalised
                                </span>
                              )}
                              {(item.active_count || 0) > 0 && (
                                <span className="badge" style={{ backgroundColor: '#cfe2ff', color: '#0d6efd', padding: '4px 8px', fontSize: '11px' }}>
                                  <FileText size={10} className="me-1" /> {item.active_count} Active
                                </span>
                              )}
                              {(item.cancelled_count || 0) > 0 && (
                                <span className="badge" style={{ backgroundColor: '#fde8ea', color: '#c70e2a', padding: '4px 8px', fontSize: '11px' }}>
                                  <XCircle size={10} className="me-1" /> {item.cancelled_count} Cancelled
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="table-responsive">
                      <Table
                        loading={loading}
                        rowClassName={rowClassName}
                        pagination={{
                          total: filteredData.length,
                          showTotal: (total, range) =>
                            `Showing ${range[0]} to ${range[1]} of ${total} policy types`,
                          showSizeChanger: true,
                          onShowSizeChange: onShowSizeChange,
                          itemRender: itemRender,
                          defaultPageSize: 10,
                        }}
                        style={{ overflowX: "auto" }}
                        columns={columns}
                        dataSource={filteredData}
                        rowKey={(record) => record.key}
                        locale={{ emptyText: 'No policy types found' }}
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
        /* High contrast zebra stripes */
        .table-row-even > td { background-color: #ffffff !important; }
        .table-row-odd > td { background-color: #f1f5f9 !important; } 
        
        .table-row-even:hover > td { background-color: #e0e7ff !important; }
        .table-row-odd:hover > td { background-color: #e0e7ff !important; }

        .ant-table-tbody > tr > td { padding: 10px 12px !important; }
        .ant-table-thead > tr > th {
          background-color: #e2e8f0 !important; 
          font-weight: 600 !important;
          color: #1e293b !important;
          padding: 12px 12px !important;
          border-bottom: 2px solid #cbd5e1 !important;
        }
        .ant-table-tbody > tr > td:first-child {
          border-left: 3px solid transparent;
        }
        .ant-table-tbody > tr.table-row-even:hover > td:first-child {
          border-left-color: #2a9d36;
        }
        .ant-table-tbody > tr.table-row-odd:hover > td:first-child {
          border-left-color: #2a9d36;
        }
      `}</style>
      {/* Modal */}
      {modalOpen && (
        <div className="modal show d-block app-modal app-modal--md" tabIndex={-1} role="dialog">
          <div className="modal-dialog modal-dialog-centered" role="document">
            <div className="modal-content">
              <div className="modal-header app-modal__header">
                <h5 className="modal-title">{modalContent.title}</h5>
                <button type="button" className="btn-close" onClick={closeModal} />
              </div>
              <div className="modal-body">
                {modalContent.body}
              </div>
              {modalContent.footer}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AdminPolicyTypes;
