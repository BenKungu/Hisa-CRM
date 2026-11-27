import { useState, useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { Table } from "antd";
import "bootstrap/dist/css/bootstrap.css";
import "bootstrap-daterangepicker/daterangepicker.css";
import { itemRender, onShowSizeChange } from "../paginationfunction";
import SidebarNav from "../sidebar";
import Header from "../header";
import {
  Eye, Edit, Trash2, Search, FileText, Filter, X,
  User, Mail, Phone, Users, CheckCircle
} from 'react-feather';
import { clientService } from '../../services/client';
import { policyService } from '../../services/policy';
import { omService } from '../../services/om';
import { giService } from '../../services/gi';
import { useIsMobile } from '../../hooks/useIsMobile';

// ============================================================================
// TYPES
// ============================================================================

interface Client {
  id: string;
  client_name: string;
  full_name: string;
  first_name: string;
  last_name: string;
  title: string;
  id_no: string;
  phone_no: string;
  email: string;
  dob: string | null;
  date_of_registration: string;
  policy_count: number;
  finalised_count: number;
  agent_name: string;
  agent_code: string;
  created_at: string;
  updated_at: string;
  employer?: string | null;
  occupation?: string | null;
  residential_address?: string | null;
  postal_address?: string | null;
}

interface Policy {
  id: string;
  policy_number: string;
  policy_status: string;
  product_type: string;
  new_gross_premium: number;
  annualised_premium: number;
  inception_date: string;
  agent_name: string;
  agent_code: string;
  client_id: string;
  bank_name: string | null;
  bank_branch_code: string | null;
  bank_branch_name: string | null;
  bank_account_number: string | null;
}

// ============================================================================
// COMPONENT
// ============================================================================

const AdminClients = () => {
  const isMobile = useIsMobile();
  // --------------------------------------------------------------------------
  // State – data
  // --------------------------------------------------------------------------
  const [data, setData] = useState<Client[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
  const [mmfFilter, setMmfFilter] = useState<'default' | 'all' | 'no_mmf'>('default');

  // --------------------------------------------------------------------------
  // State – filters
  // --------------------------------------------------------------------------
  const [filters, setFilters] = useState({
    policyCount: [] as string[],
    status: [] as string[],
    agent: [] as string[],
    dobFilter: { type: 'none' } as { type: string; month?: number; day?: number },
    clientType: [] as string[],
  });
  const [showFilters, setShowFilters] = useState(false);

  // --------------------------------------------------------------------------
  // State – view/delete modal
  // --------------------------------------------------------------------------
  const [modalOpen, setModalOpen] = useState(false);
  const [modalAction, setModalAction] = useState<'view' | 'delete' | null>(null);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [clientPolicies, setClientPolicies] = useState<Policy[]>([]);
  const [clientOmPolicies, setClientOmPolicies] = useState<any[]>([]);
  const [clientGiPolicies, setClientGiPolicies] = useState<any[]>([]);
  const [loadingPolicies, setLoadingPolicies] = useState(false);
  const [bankHistory, setBankHistory] = useState<any[]>([]);
  const [loadingBankHistory, setLoadingBankHistory] = useState(false);

  // --------------------------------------------------------------------------
  // State – export
  // --------------------------------------------------------------------------
  const [downloading, setDownloading] = useState(false);

  // --------------------------------------------------------------------------
  // Router
  // --------------------------------------------------------------------------
  const navigate = useNavigate();
  const location = useLocation();

  // --------------------------------------------------------------------------
  // Static filter options
  // --------------------------------------------------------------------------
  const policyCountOptions = ['0', '1-5', '6-10', '10+'];
  const statusOptions = ['Active', 'Inactive'];

  // Unique agent names derived from the loaded client list
  const agentOptions: string[] = (() => {
  const names = new Set<string>();
  let hasNoAgent = false;

  data.forEach(c => {
    if (!c.agent_name || c.agent_name === 'N/A' || c.agent_name === '--') {
      hasNoAgent = true;
    } else {
      names.add(c.agent_name);
    }
  });

  const list = Array.from(names).sort();
  if (hasNoAgent) list.unshift('No Agent');
  return list;
})();

  // ==========================================================================
  // HELPERS
  // ==========================================================================

  /** Add correct ordinal suffix (1 → st, 2 → nd, 3 → rd, everything else → th). */
  const getOrdinal = (n: number): string => {
    const lastTwo = n % 100;
    if (lastTwo >= 11 && lastTwo <= 13) return 'th';
    const lastDigit = n % 10;
    if (lastDigit === 1) return 'st';
    if (lastDigit === 2) return 'nd';
    if (lastDigit === 3) return 'rd';
    return 'th';
  };

  /** Format a number as a thousands-separated currency string. */
  const formatCurrency = (value: any) => {
    if (!value && value !== 0) return '0';
    const num = Number(value);
    if (isNaN(num)) return '0';
    return num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  };

  /** Short date with ordinal, e.g., "10th Jun 2027". */
  const formatDateCompact = (dateString: string) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return 'N/A';
    const day = date.getDate();
    const month = date.toLocaleString('default', { month: 'short' });
    const year = date.getFullYear();
    return `${day}${getOrdinal(day)} ${month} ${year}`;
  };

    /** Long birthday format with year, e.g., "10th June 1980". */
  const formatBirthday = (dateString: string | null) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return 'N/A';
    const day = date.getDate();
    const month = date.toLocaleString('default', { month: 'long' });
    const year = date.getFullYear();
    return `${day}${getOrdinal(day)} ${month} ${year}`;
  };

  /** Two-letter uppercase initials from a full name. */
  const getInitials = (name: string) => {
    if (!name) return 'U';
    const parts = name.trim().split(' ');
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  };

  /** Deterministic avatar colour based on name length. */
  const getAvatarColor = (name: string) => {
    const colors = ['#2c3e8f', '#6f42c1'];
    return colors[(name?.length || 0) % colors.length];
  };

  /**
   * Check whether a phone number matches a search term, regardless of format.
   * Handles: leading 0, country code 254, partial & suffix matches.
   */
  const phoneMatches = (phone: string | undefined | null, search: string): boolean => {
    if (!phone || !search) return false;
    const phoneDigits = phone.replace(/\D/g, '');
    const searchDigits = search.replace(/\D/g, '');
    if (!searchDigits) return false;

    if (phoneDigits.includes(searchDigits) || searchDigits.includes(phoneDigits)) return true;

    const searchNoLeadingZero = searchDigits.replace(/^0+/, '');
    if (searchNoLeadingZero && phoneDigits.includes(searchNoLeadingZero)) return true;

    const phoneNoCountry = phoneDigits.replace(/^254/, '');
    if (phoneNoCountry && searchDigits.includes(phoneNoCountry)) return true;

    const minLen = Math.min(phoneDigits.length, searchDigits.length);
    if (minLen >= 4) {
      const phoneSuffix = phoneDigits.slice(-minLen);
      const searchSuffix = searchDigits.slice(-minLen);
      if (phoneSuffix === searchSuffix) return true;
    }
    return false;
  };

  /** Are any filters active? */
  const hasActiveFilters = () => {
    return filters.policyCount.length > 0 ||
           filters.status.length > 0 ||
           filters.agent.length > 0 ||
           filters.dobFilter.type !== 'none' ||
           filters.clientType.length > 0 ||
           searchTerm.trim().length > 0;
  };

  /** Reset all filters + search to defaults. */
  const resetFilters = () => {
    setFilters({ policyCount: [], status: [], agent: [], dobFilter: { type: 'none' }, clientType: [] });
    setSearchTerm('');
  };

  // ==========================================================================
  // DATA LOADING
  // ==========================================================================

    const loadClients = async () => {
  setLoading(true);
  setError('');
  try {
    const response = await clientService.getClients({ mmfFilter });
    if (response.success) setData(response.data);
    else setError('Failed to load clients');
  } catch (err: any) {
    setError(err.error || 'Failed to load clients');
  } finally {
    setLoading(false);
  }
};

  const loadClientPolicies = async (clientId: string) => {
    setLoadingPolicies(true);
    try {
      const response = await policyService.getPolicies();
      if (response.success) {
        const clientPoliciesData = response.data.filter((p: any) => p.client_id === clientId);
        setClientPolicies(clientPoliciesData);
      }
    } catch (err) {
      console.error('Error loading client policies:', err);
    } finally {
      setLoadingPolicies(false);
    }
  };

      const loadBankHistory = async (clientId: string) => {
    setLoadingBankHistory(true);
    try {
      const response = await clientService.getClientBankHistory(clientId);
      if (response.success) setBankHistory(response.data);
    } catch (err) {
      console.error('Error loading bank history:', err);
    } finally {
      setLoadingBankHistory(false);
    }
  };

  // Read `?search=` query param from the URL
    useEffect(() => {
  const params = new URLSearchParams(location.search);
  const searchQuery = params.get('search');
  if (searchQuery) {
    setSearchTerm(searchQuery);
    setMmfFilter('all');
  }
}, [location.search]);

  useEffect(() => {
  loadClients();
}, [mmfFilter]);

  // ==========================================================================
  // HANDLERS – Export
  // ==========================================================================

  const fallbackDownload = (blob: Blob) => {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `clients_${new Date().toISOString().slice(0,10)}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  const handleExport = async () => {
    if (!hasActiveFilters()) return;
    setDownloading(true);

    try {
      // Build filter params from current filter state
            const params: any = {};
if (searchTerm) params.search = searchTerm;
if (filters.policyCount.length > 0) params.policyCount = filters.policyCount;
if (filters.status.length > 0) params.status = filters.status;
if (filters.agent.length > 0) params.agent = filters.agent.join(',');
if (filters.clientType.length > 0) params.clientType = filters.clientType;   
params.mmfFilter = mmfFilter;
if (filters.dobFilter.type !== 'none')  {
        params.dobType = filters.dobFilter.type;
        if (filters.dobFilter.type === 'custom') {
          params.dobMonth = filters.dobFilter.month;
          params.dobDay = filters.dobFilter.day;
        }
      }

      const blob = await clientService.exportClients(params);

      // Prefer the File System Access API when available (lets user pick save location)
      if ('showSaveFilePicker' in window) {
        try {
          const handle = await (window as any).showSaveFilePicker({
            suggestedName: `clients_${new Date().toISOString().slice(0,10)}.xlsx`,
            types: [{
              description: 'Excel File',
              accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] }
            }]
          });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
        } catch (err: any) {
          if (err.name !== 'AbortError' && err.name !== 'SecurityError') {
            fallbackDownload(blob);
          }
        }
      } else {
        fallbackDownload(blob);
      }
    } catch (err) {
      alert('Failed to download clients.');
    } finally {
      setDownloading(false);
    }
  };

  // ==========================================================================
  // HANDLERS – View / Delete modal
  // ==========================================================================

      const openModal = async (action: 'view' | 'delete', client: Client) => {
    setModalAction(action);
    setSelectedClient(client);
    setModalOpen(true);
    if (action === 'view') {
      loadClientOmPolicies(client.id);
      loadClientGiPolicies(client.id);
      await loadClientPolicies(client.id);
      await loadBankHistory(client.id);
    }
  };

  // Old Mutual policies loosely linked to this client (phone + name, or exact name)
  const loadClientOmPolicies = async (clientId: string) => {
    try {
      const response = await omService.getOmPolicies({ clientId });
      setClientOmPolicies(response.success ? response.data : []);
    } catch {
      setClientOmPolicies([]);
    }
  };

  // GI & Medical entries linked to this client (ID, phone + name, or exact name)
  const loadClientGiPolicies = async (clientId: string) => {
    try {
      const response = await giService.getGiPolicies({ clientId });
      setClientGiPolicies(response.success ? response.data : []);
    } catch {
      setClientGiPolicies([]);
    }
  };

  const closeModal = () => {
    setModalOpen(false);
    setModalAction(null);
    setSelectedClient(null);
    setClientPolicies([]);
    setClientOmPolicies([]);
    setClientGiPolicies([]);
    setBankHistory([]);
  };

  const confirmDelete = async () => {
    if (!selectedClient) return;
    try {
      const response = await clientService.deleteClient(selectedClient.id);
      if (response.success) {
        await loadClients();
        closeModal();
      } else {
        alert(response.error || 'Failed to delete client');
      }
    } catch (err: any) {
      alert(err.error || 'Failed to delete client');
    }
  };

  // ==========================================================================
  // FILTERING LOGIC
  // ==========================================================================

  const getFilteredData = () => {
    let filtered = data;

    // Policy count buckets
    if (filters.policyCount.length > 0) {
      filtered = filtered.filter(item => {
        const count = item.policy_count || 0;
        return filters.policyCount.some(range => {
          if (range === '0') return count === 0;
          if (range === '1-5') return count >= 1 && count <= 5;
          if (range === '6-10') return count >= 6 && count <= 10;
          if (range === '10+') return count > 10;
          return false;
        });
      });
    }

    // Active / Inactive
    if (filters.status.length > 0) {
      filtered = filtered.filter(item => {
        const isActive = item.policy_count > 0;
        return filters.status.some(status => {
          if (status === 'Active') return isActive;
          if (status === 'Inactive') return !isActive;
          return false;
        });
      });
    }

    if (filters.clientType.length > 0) {
  filtered = filtered.filter(item => {
    const hasPolicies = (item.policy_count || 0) > 0;
    const hasMmf = ((item as any).mmf_count || 0) > 0;
    return filters.clientType.some(t => {
      if (t === 'Insurance') return hasPolicies;
      if (t === 'MMF') return hasMmf;
      return false;
    });
  });
}

    // Agent
    if (filters.agent.length > 0) {
  filtered = filtered.filter(item => {
    const displayAgent = (!item.agent_name || item.agent_name === 'N/A' || item.agent_name === '--')
      ? 'No Agent'
      : item.agent_name;
    return filters.agent.includes(displayAgent);
  });
}

    // Birthday filter – compares only month/day, ignores year
    if (filters.dobFilter.type !== 'none') {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      let startDate: Date | null = null;
      let endDate: Date | null = null;

      switch (filters.dobFilter.type) {
        case 'today':
          startDate = new Date(today);
          endDate = new Date(today);
          break;
        case 'thisWeek': {
          startDate = new Date(today);
          endDate = new Date(today);
          endDate.setDate(endDate.getDate() + 6);
          break;
        }
        case 'thisMonth': {
          startDate = new Date(now.getFullYear(), now.getMonth(), 1);
          endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
          break;
        }
        case 'custom': {
          if (filters.dobFilter.month && filters.dobFilter.day) {
            const month = filters.dobFilter.month;
            const day = filters.dobFilter.day;
            let bday = new Date(now.getFullYear(), month - 1, day);
            if (bday < today) {
              bday = new Date(now.getFullYear() + 1, month - 1, day);
            }
            startDate = new Date(bday);
            endDate = new Date(bday);
          }
          break;
        }
        default: break;
      }

      if (startDate && endDate) {
        filtered = filtered.filter(item => {
          if (!item.dob) return false;
          const dob = new Date(item.dob);
          const dobMonth = dob.getMonth() + 1;
          const dobDay = dob.getDate();

          // Next occurrence of this birthday on/after startDate
          const getNextBirthday = (month: number, day: number, fromDate: Date) => {
            let bday = new Date(fromDate.getFullYear(), month - 1, day);
            if (bday < fromDate) {
              bday = new Date(fromDate.getFullYear() + 1, month - 1, day);
            }
            return bday;
          };

          const nextBday = getNextBirthday(dobMonth, dobDay, startDate);
          return nextBday >= startDate && nextBday <= endDate;
        });
      }
    }

    // Free-text search (name / ID / email / phone)
    if (searchTerm) {
      const tokens = searchTerm
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length > 0);

      filtered = filtered.filter((item) => {
        return tokens.every((token) => {
          const inName =
            item.client_name?.toLowerCase().includes(token) ||
            item.full_name?.toLowerCase().includes(token) ||
            item.first_name?.toLowerCase().includes(token) ||
            item.last_name?.toLowerCase().includes(token);
          const inId = item.id_no?.toLowerCase().includes(token);
          const inEmail = item.email?.toLowerCase().includes(token);
          const inPhone = item.phone_no
            ? phoneMatches(item.phone_no, token)
            : false;
          return inName || inId || inEmail || inPhone;
        });
      });
    }

    return filtered;
  };

  const filteredData = getFilteredData();

  // ==========================================================================
  // TABLE COLUMNS
  // ==========================================================================

    const columns = [
    {
      title: "Client",
      dataIndex: "client_name",
      width: 250,
      render: (text: string, record: any) => {
        const displayName = text || 'N/A';
        return (
          <div className="d-flex align-items-center justify-content-between w-100 pe-2">
            <div className="d-flex align-items-center">
              <span
                className="avatar me-2 rounded-circle d-inline-flex align-items-center justify-content-center"
                style={{
                  width: '32px', height: '32px', minWidth: '32px', minHeight: '32px',
                  backgroundColor: getAvatarColor(displayName), color: '#fff',
                  fontSize: '13px', fontWeight: 'bold', textTransform: 'uppercase',
                  borderRadius: '50%', flexShrink: 0
                }}
              >
                {getInitials(displayName)}
              </span>
              <div>
                <div style={{ fontWeight: '500', fontSize: '13px' }}>{displayName}</div>
                <div style={{ fontSize: '11px', color: '#999' }}>
                  ID: {record.id_no || 'No ID'}
                </div>
              </div>
            </div>

            {/* QUICK VIEW EYE ICON */}
            <button
              className="btn btn-sm btn-link p-1 text-muted"
              onClick={() => openModal('view', record)}
              title="Quick View"
              style={{ textDecoration: 'none' }}
            >
              <Eye size={16} />
            </button>
          </div>
        );
      },
      sorter: (a: any, b: any) => (a.client_name || '').localeCompare(b.client_name || ''),
    },
    
    {
      title: "Phone",
      dataIndex: "phone_no",
      width: 130,
      render: (text: string) => (
        <span style={{ fontSize: '13px' }}>
          <Phone size={13} className="me-1" style={{ color: '#999' }} />
          {text || '—'}
        </span>
      ),
      sorter: (a: any, b: any) => (a.phone_no || '').localeCompare(b.phone_no || ''),
    },

{
      title: "Agent",
      dataIndex: "agent_name",
      width: 140,
      render: (text: string) => {
        const display = !text || text === 'N/A' || text === '--' ? 'No Agent' : text;
        return (
          <span style={{ fontSize: '13px', color: display === 'No Agent' ? '#999' : '#555' }}>
            <Users size={13} className="me-1" style={{ color: '#999' }} />
            {display}
          </span>
        );
      },
      sorter: (a: any, b: any) => (a.agent_name || '').localeCompare(b.agent_name || ''),
    },

    {
      title: "Email",
      dataIndex: "email",
      width: 170,
      render: (text: string) => (
        <span style={{ fontSize: '13px' }}>
          <Mail size={13} className="me-1" style={{ color: '#999' }} />
          {text || '—'}
        </span>
      ),
      sorter: (a: any, b: any) => (a.email || '').localeCompare(b.email || ''),
    },
    {
      title: "Total Policies",
      dataIndex: "policy_count",
      width: 110,
      align: 'center' as const,
      render: (count: number) => {
        const color = count > 0 ? '#2a9d36' : '#999';
        return (
          <span style={{
            fontWeight: '600', fontSize: '15px', color: color,
            backgroundColor: count > 0 ? '#e8f5e9' : '#f5f5f5',
            padding: '2px 12px', borderRadius: '12px', display: 'inline-block'
          }}>
            {count || 0}
          </span>
        );
      },
      sorter: (a: any, b: any) => (a.policy_count || 0) - (b.policy_count || 0),
    },
    {
      title: "DOB",
      dataIndex: "dob",
      width: 120,
      render: (text: string) => {
        if (!text) return '—';
        const date = new Date(text);
        if (isNaN(date.getTime())) return '—';
        const day = date.getDate();
        const month = date.toLocaleString('default', { month: 'short' });
        const year = date.getFullYear();
        return `${day}${getOrdinal(day)} ${month} ${year}`;
      },
      sorter: (a: any, b: any) => (a.dob || '').localeCompare(b.dob || ''),
    },
    
    {
      title: "Occupation",
      dataIndex: "occupation",
      width: 160,
      render: (text: string) => (
        <span style={{ fontSize: '13px', color: '#555' }}>{text || '—'}</span>
      ),
      sorter: (a: any, b: any) => (a.occupation || '').localeCompare(b.occupation || ''),
    },
    {
      title: "Last Updated",
      dataIndex: "updated_at",
      width: 130,
      render: (date: string) => {
        if (!date) return '—';
        const updated = new Date(date);
        const now = new Date();
        const diffMs = now.getTime() - updated.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);
        let timeAgo = '';
        if (diffMins < 1) timeAgo = 'Now';
        else if (diffMins < 60) timeAgo = `${diffMins}m`;
        else if (diffHours < 24) timeAgo = `${diffHours}h`;
        else timeAgo = `${diffDays}d`;

        return (
          <div style={{ fontSize: '11px' }}>
            <div>{formatDateCompact(date)}</div>
            <div style={{ color: '#999', fontSize: '10px' }}>{timeAgo}</div>
          </div>
        );
      },
      sorter: (a: any, b: any) =>
        new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime(),
    },
    {
      title: "",
      dataIndex: "",
      width: 100,
      className: "text-end",
      fixed: 'right' as const, // STICK TO RIGHT
      render: (_: any, record: Client) => (
        <div className="text-end" style={{ display: 'flex', gap: '4px', justifyContent: 'flex-end' }}>
          <button
            className="btn btn-sm"
            onClick={() => openModal('view', record)}
            title="View"
            style={{ backgroundColor: '#2a9d36', color: '#fff', border: 'none', padding: '2px 6px', borderRadius: '4px' }}
          >
            <Eye size={13} />
          </button>
          <button
            className="btn btn-sm"
            disabled
            title="Edit (Coming soon)"
            style={{
              backgroundColor: '#6c757d', color: '#fff', border: 'none',
              padding: '2px 6px', opacity: 0.4, cursor: 'not-allowed', borderRadius: '4px'
            }}
          >
            <Edit size={13} />
          </button>
          <button
            className="btn btn-sm"
            onClick={() => openModal('delete', record)}
            title="Delete"
            style={{ backgroundColor: '#c70e2a', color: '#fff', border: 'none', padding: '2px 6px', borderRadius: '4px' }}
          >
            <Trash2 size={13} />
          </button>
        </div>
      ),
    },
  ];

  // ==========================================================================
  // MODAL CONTENT – View / Delete
  // ==========================================================================

  const getModalContent = () => {
    // ---- Delete confirmation ----
    if (modalAction === 'delete' && selectedClient) {
      const hasPolicies = selectedClient.policy_count > 0;
      return {
        title: 'Delete Client',
        body: (
          <div>
            <p>Are you sure you want to delete client <strong>{selectedClient.client_name}</strong>?</p>
            <p className="text-muted">ID: {selectedClient.id_no || 'N/A'}</p>
            {hasPolicies ? (
              <p className="text-danger">
                ⚠️ This client has <strong>{selectedClient.policy_count}</strong> active policy(s).
                You must delete all policies first before deleting this client.
              </p>
            ) : (
              <p className="text-danger">This action cannot be undone.</p>
            )}
          </div>
        ),
        footer: (
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={closeModal}>Cancel</button>
            {!hasPolicies && (
              <button type="button" className="btn btn-app-danger" onClick={confirmDelete}>
                Yes, Delete
              </button>
            )}
          </div>
        ),
      };
    }

    // ---- View details ----
    if (modalAction === 'view' && selectedClient) {
      const hasPolicies = clientPolicies.length > 0;
      const agentName = (!selectedClient.agent_name || selectedClient.agent_name === 'N/A' || selectedClient.agent_name === '--')
  ? 'No Agent'
  : selectedClient.agent_name;
const agentCode = selectedClient.agent_code && selectedClient.agent_code !== 'N/A'
  ? selectedClient.agent_code
  : '';
      const displayName = selectedClient.client_name || 'N/A';
      const fullNameWithTitle = selectedClient.title
        ? `${selectedClient.title} ${displayName}`
        : displayName;

      return {
        title: 'Client Details',
        body: (
          <div>
            {/* Client header with avatar */}
            <div className="app-modal__hero">
              <span className="app-modal__avatar" style={{ backgroundColor: getAvatarColor(displayName) }}>
                {getInitials(displayName)}
              </span>
              <div className="app-modal__shrink">
                <h5 className="app-modal__hero-title">{fullNameWithTitle}</h5>
                <div className="app-modal__hero-sub">
                  ID: {selectedClient.id_no || 'N/A'} · {selectedClient.policy_count || 0} Total · {selectedClient.finalised_count || 0} Finalised
                </div>
                <div className="app-modal__hero-meta">
                  Agent: {agentName} {agentCode ? `(${agentCode})` : ''}
                </div>
              </div>
            </div>

            {/* Two-column client data (stacks on mobile) */}
            <div className="row">
              <div className="col-12 col-sm-6">
                <div className="app-modal__field">
                  <span className="app-modal__label">Full Name</span>
                  <div className="app-modal__value">{fullNameWithTitle}</div>
                </div>
                <div className="app-modal__field">
                  <span className="app-modal__label">First Name</span>
                  <div className="app-modal__value">{selectedClient.first_name || 'N/A'}</div>
                </div>
                <div className="app-modal__field">
                  <span className="app-modal__label">Birthday</span>
                  <div className="app-modal__value app-modal__value--accent">
                    {selectedClient.dob ? formatBirthday(selectedClient.dob) : 'N/A'}
                  </div>
                </div>
                <div className="app-modal__field">
                  <span className="app-modal__label">ID Number</span>
                  <div className="app-modal__value">{selectedClient.id_no || 'N/A'}</div>
                </div>
              </div>
              <div className="col-12 col-sm-6">
                <div className="app-modal__field">
                  <span className="app-modal__label">Phone</span>
                  <div className="app-modal__value app-modal__value--link">{selectedClient.phone_no || 'N/A'}</div>
                </div>
                <div className="app-modal__field">
                  <span className="app-modal__label">Email</span>
                  <div className="app-modal__value">{selectedClient.email || 'N/A'}</div>
                </div>
                <div className="app-modal__field">
                  <span className="app-modal__label">Total Policies</span>
                  <div className="app-modal__value app-modal__value--strong app-modal__value--success">{selectedClient.policy_count || 0}</div>
                </div>
                <div className="app-modal__field">
                  <span className="app-modal__label">Last Updated</span>
                  <div className="app-modal__value">
                    {selectedClient.updated_at ? formatDateCompact(selectedClient.updated_at) : 'N/A'}
                  </div>
                </div>
              </div>
            </div>

            {/* Agent section */}
            {agentName !== 'N/A' && (
              <div className="app-modal__section">
                <div className="row">
                  <div className="col-12 col-sm-6 app-modal__field">
                    <span className="app-modal__label">Agent Name</span>
                    <div className="app-modal__value">{agentName}</div>
                  </div>
                  <div className="col-12 col-sm-6 app-modal__field">
                    <span className="app-modal__label">Agent Code</span>
                    <div className="app-modal__value">{agentCode}</div>
                  </div>
                </div>
              </div>
            )}

            {/* Employment */}
            {(selectedClient.employer || selectedClient.occupation) && (
              <div className="app-modal__section app-modal__section--green">
                <div className="app-modal__section-title">🏢 Employment</div>
                <div className="row">
                  <div className="col-12 col-sm-6 app-modal__field">
                    <span className="app-modal__label">Employer</span>
                    <div className="app-modal__value">{selectedClient.employer || 'N/A'}</div>
                  </div>
                  <div className="col-12 col-sm-6 app-modal__field">
                    <span className="app-modal__label">Occupation</span>
                    <div className="app-modal__value">{selectedClient.occupation || 'N/A'}</div>
                  </div>
                </div>
              </div>
            )}

            {/* Addresses */}
            {(selectedClient.residential_address || selectedClient.postal_address) && (
              <div className="app-modal__section">
                <div className="app-modal__section-title">📍 Addresses</div>
                <div className="row">
                  <div className="col-12 col-sm-6 app-modal__field">
                    <span className="app-modal__label">Residential</span>
                    <div className="app-modal__value">{selectedClient.residential_address || 'N/A'}</div>
                  </div>
                  <div className="col-12 col-sm-6 app-modal__field">
                    <span className="app-modal__label">Postal</span>
                    <div className="app-modal__value">{selectedClient.postal_address || 'N/A'}</div>
                  </div>
                </div>
              </div>
            )}

            {/* Policies section */}
            <hr />
            <h6 className="mt-3 app-modal__heading">
              <FileText size={14} className="me-1" /> Policies ({clientPolicies.length})
              <span className="ms-2 text-success app-modal__small">
                <CheckCircle size={12} className="me-1" />
                {clientPolicies.filter(p => p.policy_status?.toLowerCase().includes('finalised')).length} Finalised
              </span>
            </h6>
            {loadingPolicies ? (
              <p className="text-muted app-modal__note">Loading policies...</p>
            ) : !hasPolicies ? (
              <p className="text-muted app-modal__note">No policies found for this client</p>
            ) : (
              <div className="app-modal__list">
                {clientPolicies.map((policy, idx) => (
                  <div key={idx} className="app-modal__list-item">
                    <div className="app-modal__shrink">
                      <a
                        href={`/businesses?search=${policy.policy_number}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="app-modal__link"
                      >
                        {policy.policy_number}
                      </a>
                      <span className="text-muted app-modal__tiny ms-2">
                        {policy.product_type || 'N/A'}
                      </span>
                      {(policy.bank_name || policy.bank_account_number) && (
                        <div className="app-modal__tiny mt-1">
                          🏦 {policy.bank_name || 'N/A'}
                          {policy.bank_account_number ? ` · ${policy.bank_account_number}` : ''}
                        </div>
                      )}
                    </div>
                    <div>
                      <span className={`badge ${
                        policy.policy_status?.toLowerCase().includes('finalised') ? 'bg-success' :
                        policy.policy_status?.toLowerCase().includes('unfinalised') ? 'bg-warning text-dark' :
                        policy.policy_status?.toLowerCase().includes('cancelled') ? 'bg-danger' : 'bg-secondary'
                      }`}>
                        {policy.policy_status || 'N/A'}
                      </span>
                      <span className="ms-2 app-modal__small app-modal__value--success">
                        KES {formatCurrency(policy.new_gross_premium)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {clientOmPolicies.length > 0 && (
              <>
                <hr />
                <h6 className="mt-3 app-modal__heading">
                  🛡️ Old Mutual Policies ({clientOmPolicies.length})
                </h6>
                <p className="text-muted app-modal__tiny mb-2">
                  Linked by phone number and name — Old Mutual does not provide ID numbers.
                </p>
                <div className="app-modal__list">
                  {clientOmPolicies.map((p: any) => (
                    <div key={p.id} className="app-modal__list-item">
                      <div className="app-modal__shrink">
                        <Link to={`/om-policies?search=${encodeURIComponent(p.contract_id)}`} className="app-modal__link">
                          {p.contract_id}
                        </Link>
                        <span className="text-muted app-modal__tiny ms-2">{p.contract_type || 'N/A'}</span>
                      </div>
                      <div>
                        <span className={`badge ${p.payment_status === 'ACTIVE' ? 'bg-success' : 'bg-secondary'}`}>
                          {p.status_reason || p.payment_status || 'N/A'}
                        </span>
                        <span className="ms-2 app-modal__small app-modal__value--success">
                          KES {formatCurrency(p.premium)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
            {clientGiPolicies.length > 0 && (
              <>
                <hr />
                <h6 className="mt-3 app-modal__heading">
                  ❤️ GI & Medical ({clientGiPolicies.length})
                </h6>
                <div className="app-modal__list">
                  {clientGiPolicies.map((p: any) => (
                    <div key={p.id} className="app-modal__list-item">
                      <div className="app-modal__shrink">
                        <Link to={`/gi-policies?search=${encodeURIComponent(p.client_name)}`} className="app-modal__link">
                          {p.product || 'N/A'}
                        </Link>
                        <span className="text-muted app-modal__tiny ms-2">
                          {p.insurer || 'N/A'} · {p.business_type === 'RENEWAL' ? 'Renewal' : 'New business'}
                          {p.period_month ? ` · ${p.period_month}` : ''}
                        </span>
                      </div>
                      <span className="app-modal__small app-modal__value--success">
                        {p.premium ? `KES ${formatCurrency(p.premium)}` : '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
            {((selectedClient as any).mmf_count || 0) > 0 && (
              <>
                <hr />
                <h6 className="mt-3 app-modal__heading app-modal__heading--mmf">
                  💼 MMF Accounts ({((selectedClient as any).mmf_count)})
                </h6>
                <p className="text-muted app-modal__small">
                  This client also holds an MMF account. Click below to see the account.
                </p>
                <Link
                  to={`/mmf?search=${encodeURIComponent(
                    selectedClient.phone_no ||
                    selectedClient.email ||
                    selectedClient.client_name
                  )}`}
                  className="btn btn-sm btn-app-mmf"
                >
                  View MMF Account
                </Link>
              </>
            )}

                        {/* Bank Details — grouped by account */}
            {(() => {
              const bankGroups: Array<{
                bank_name: string;
                bank_branch_name: string;
                bank_branch_code: string;
                bank_account_number: string;
                policies: string[];
              }> = [];

              clientPolicies.forEach((p) => {
                if (!p.bank_name && !p.bank_account_number) return;
                const key = `${p.bank_name || ''}||${p.bank_account_number || ''}`;
                let group = bankGroups.find(
                  (g) => `${g.bank_name}||${g.bank_account_number}` === key
                );
                if (!group) {
                  group = {
                    bank_name: p.bank_name || '',
                    bank_branch_name: p.bank_branch_name || '',
                    bank_branch_code: p.bank_branch_code || '',
                    bank_account_number: p.bank_account_number || '',
                    policies: [],
                  };
                  bankGroups.push(group);
                }
                if (p.policy_number) group.policies.push(p.policy_number);
              });

              if (bankGroups.length === 0) return null;

              return (
                <>
                  <hr />
                  <h6 className="mt-3 app-modal__heading">🏦 Bank Details</h6>
                  {bankGroups.map((g, idx) => (
                    <div key={idx} className="app-modal__section app-modal__section--bank">
                      <div className="app-modal__value app-modal__value--strong app-modal__value--danger">
                        {g.bank_name || 'N/A'}
                      </div>
                      {g.bank_branch_name && (
                        <div className="app-modal__hero-sub app-modal__small mt-1">
                          Branch: {g.bank_branch_name}
                          {g.bank_branch_code ? ` (${g.bank_branch_code})` : ''}
                        </div>
                      )}
                      {g.bank_account_number && (
                        <div className="app-modal__value--mono app-modal__note mt-1">
                          {g.bank_account_number}
                        </div>
                      )}
                      {g.policies.length > 0 && (
                        <div className="app-modal__tiny mt-2">
                          Policies:{' '}
                          {g.policies.map((pn, i) => (
                            <span key={i}>
                              {i > 0 && ', '}
                              <span className="app-modal__link" onClick={() => navigate(`/businesses?search=${pn}`)}>
                                {pn}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </>
              );
            })()}

            {/* Bank Amendment History */}
            {bankHistory.length > 0 && (
              <>
                <hr />
                <h6 className="mt-3 app-modal__heading">📋 Bank Amendment History</h6>
                {loadingBankHistory ? (
                  <p className="text-muted app-modal__note">Loading...</p>
                ) : (
                  <div className="app-modal__list">
                    {bankHistory.map((change: any, idx: number) => (
                      <div key={idx} className="app-modal__list-item app-modal__list-item--history">
                        <div className="app-modal__section-title mb-0">{change.policy_number}</div>
                        <div>
                          <span className="app-modal__value">{change.field}:</span>
                          <span className="app-modal__change-old">{change.old_value}</span>
                          <span className="app-modal__change-arrow">→</span>
                          <span className="app-modal__change-new">{change.new_value}</span>
                        </div>
                        <div className="app-modal__tiny mt-1">
                          {new Date(change.changed_at).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

          </div>
        ),
        footer: (
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={closeModal}>Close</button>
          </div>
        ),
      };
    }

    return { title: '', body: null, footer: null };
  };

  const modalContent = getModalContent();

  // ==========================================================================
  // RENDER
  // ==========================================================================

  const rowClassName = (_record: any, index: number) =>
    index % 2 === 0 ? 'table-row-even' : 'table-row-odd';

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
                <h3 className="page-title">Clients</h3>
                <ul className="breadcrumb">
                  <li className="breadcrumb-item">
                    <Link to="/admin-dashboard">Dashboard</Link>
                  </li>
                  <li className="breadcrumb-item active">Clients</li>
                </ul>
              </div>
              <div className="col-sm-5 text-end">
                <button
                  className="btn btn-primary"
                  style={{ backgroundColor: '#2a9d36', borderColor: '#2a9d36' }}
                  disabled
                >
                  <User size={16} className="me-1" /> Add Client
                </button>
                <span className="text-muted ms-2" style={{ fontSize: '11px' }}>(Coming soon)</span>
              </div>
            </div>
          </div>

          {error && <div className="alert alert-danger">{error}</div>}

          <div className="row">
            <div className="col-sm-12">
              <div className="card">

                {/* ---------- Card header: stats + search + filter toggle ---------- */}
                <div className="card-header">
                  <div className="row align-items-center mb-2">
                    <div className="col">
                      <h5 className="card-title mb-0">All Clients</h5>
                      <div className="d-flex align-items-center gap-3 mt-1">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ fontSize: '20px', fontWeight: '700', color: '#2a9d36' }}>
                            {filteredData.length}
                          </span>
                          <span style={{ color: '#999', fontSize: '13px' }}>Total</span>
                        </div>
                        <div style={{ width: '1px', height: '20px', backgroundColor: '#dee2e6' }} />
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ fontSize: '14px', fontWeight: '600', color: '#2a9d36' }}>
                            {filteredData.filter(c => c.policy_count > 0).length}
                          </span>
                          <span style={{ color: '#999', fontSize: '12px' }}>Active</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ fontSize: '14px', fontWeight: '600', color: '#999' }}>
                            {filteredData.filter(c => c.policy_count === 0).length}
                          </span>
                          <span style={{ color: '#999', fontSize: '12px' }}>Inactive</span>
                        </div>
                      </div>
                    </div>
                    <div className="col-auto">
                      <div className="d-flex align-items-center gap-2">
                          
                                                    <div className="btn-group btn-group-sm" role="group">
                                <button
                                  type="button"
                                  className="btn"
                                  onClick={() => setMmfFilter('default')}
                                  style={{
                                    fontSize: '12px',
                                    backgroundColor: mmfFilter === 'default' ? '#2a9d36' : '#f8f9fa',
                                    color: mmfFilter === 'default' ? '#fff' : '#333',
                                    border: '1px solid #d1d5db',
                                  }}
                                  title="Clients with insurance policies (hides pure MMF clients)"
                                >
                                  Insurance Only
                                </button>
                                <button
                                  type="button"
                                  className="btn"
                                  onClick={() => setMmfFilter('all')}
                                  style={{
                                    fontSize: '12px',
                                    backgroundColor: mmfFilter === 'all' ? '#2a9d36' : '#f8f9fa',
                                    color: mmfFilter === 'all' ? '#fff' : '#333',
                                    border: '1px solid #d1d5db',
                                  }}
                                  title="Show all clients including MMF-only"
                                >
                                  All Clients
                                </button>
                                <button
                                  type="button"
                                  className="btn"
                                  onClick={() => setMmfFilter('no_mmf')}
                                  style={{
                                    fontSize: '12px',
                                    backgroundColor: mmfFilter === 'no_mmf' ? '#c70e2a' : '#f8f9fa',
                                    color: mmfFilter === 'no_mmf' ? '#fff' : '#333',
                                    border: '1px solid #d1d5db',
                                  }}
                                  title="Show only clients who do NOT have an MMF account"
                                >
                                  No MMF
                                </button>
                              </div>

                             {/* Search */}
                        <div className="input-group input-group-sm" style={{ width: '200px' }}>
                          <span className="input-group-text bg-white">
                            <Search size={14} className="text-muted" />
                          </span>
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Search clients..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                          />
                        </div>
                        {/* Filter toggle */}
                        <button
                          className="btn btn-sm"
                          onClick={() => setShowFilters(!showFilters)}
                          style={{
                            backgroundColor: showFilters || hasActiveFilters() ? '#c70e2a' : '#f1f3f5',
                            color: showFilters || hasActiveFilters() ? '#fff' : '#333',
                            border: 'none', borderRadius: '4px', padding: '4px 10px', fontSize: '12px'
                          }}
                        >
                          <Filter size={14} className="me-1" />
                          Filters
                          {hasActiveFilters() && (
                            <span className="badge bg-white text-dark ms-1" style={{ fontSize: '10px' }}>
                              {filters.policyCount.length + filters.status.length + filters.agent.length}
                            </span>
                          )}
                        </button>
                        {/* Clear */}
                        {hasActiveFilters() && (
                          <button
                            className="btn btn-sm btn-outline-danger"
                            onClick={resetFilters}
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

                          {/* Policy count */}
                          <div className="dropdown">
                            <button
                              className="btn btn-sm dropdown-toggle"
                              data-bs-toggle="dropdown"
                              style={{ fontSize: '12px', backgroundColor: '#f8f9fa', border: '1px solid #d1d5db', borderRadius: '6px', padding: '4px 12px', color: '#333' }}
                            >
                              Policies {filters.policyCount.length > 0 && (
                                <span className="badge" style={{ backgroundColor: '#c70e2a', color: '#fff', marginLeft: '4px' }}>
                                  {filters.policyCount.length}
                                </span>
                              )}
                            </button>
                            <div className="dropdown-menu p-2" style={{ minWidth: '150px' }}>
                              {policyCountOptions.map(option => (
                                <div className="form-check" key={option}>
                                  <input
                                    className="form-check-input"
                                    type="checkbox"
                                    id={`policy-${option}`}
                                    checked={filters.policyCount.includes(option)}
                                    onChange={(e) => {
                                      if (e.target.checked) setFilters({...filters, policyCount: [...filters.policyCount, option]});
                                      else setFilters({...filters, policyCount: filters.policyCount.filter(p => p !== option)});
                                    }}
                                  />
                                  <label className="form-check-label" htmlFor={`policy-${option}`}>{option}</label>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Status */}
                          <div className="dropdown">
                            <button
                              className="btn btn-sm dropdown-toggle"
                              data-bs-toggle="dropdown"
                              style={{ fontSize: '12px', backgroundColor: '#f8f9fa', border: '1px solid #d1d5db', borderRadius: '6px', padding: '4px 12px', color: '#333' }}
                            >
                              Status {filters.status.length > 0 && (
                                <span className="badge" style={{ backgroundColor: '#c70e2a', color: '#fff', marginLeft: '4px' }}>
                                  {filters.status.length}
                                </span>
                              )}
                            </button>
                            <div className="dropdown-menu p-2" style={{ minWidth: '150px' }}>
                              {statusOptions.map(option => (
                                <div className="form-check" key={option}>
                                  <input
                                    className="form-check-input"
                                    type="checkbox"
                                    id={`status-${option}`}
                                    checked={filters.status.includes(option)}
                                    onChange={(e) => {
                                      if (e.target.checked) setFilters({...filters, status: [...filters.status, option]});
                                      else setFilters({...filters, status: filters.status.filter(s => s !== option)});
                                    }}
                                  />
                                  <label className="form-check-label" htmlFor={`status-${option}`}>{option}</label>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Agent */}
                          <div className="dropdown">
                            <button
                              className="btn btn-sm dropdown-toggle"
                              data-bs-toggle="dropdown"
                              style={{ fontSize: '12px', backgroundColor: '#f8f9fa', border: '1px solid #d1d5db', borderRadius: '6px', padding: '4px 12px', color: '#333' }}
                            >
                              Agent {filters.agent.length > 0 && (
                                <span className="badge" style={{ backgroundColor: '#c70e2a', color: '#fff', marginLeft: '4px' }}>
                                  {filters.agent.length}
                                </span>
                              )}
                            </button>
                            <div className="dropdown-menu p-2" style={{ minWidth: '180px' }}>
                              {agentOptions.map(option => (
                                <div className="form-check" key={option}>
                                  <input
                                    className="form-check-input"
                                    type="checkbox"
                                    id={`agent-${option}`}
                                    checked={filters.agent.includes(option)}
                                    onChange={(e) => {
                                      if (e.target.checked) setFilters({...filters, agent: [...filters.agent, option]});
                                      else setFilters({...filters, agent: filters.agent.filter(a => a !== option)});
                                    }}
                                  />
                                  <label className="form-check-label" htmlFor={`agent-${option}`}>{option}</label>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Birthday */}
                          <div className="dropdown">
                            <button
                              className="btn btn-sm dropdown-toggle"
                              data-bs-toggle="dropdown"
                              style={{ fontSize: '12px', backgroundColor: '#f8f9fa', border: '1px solid #d1d5db', borderRadius: '6px', padding: '4px 12px', color: '#333' }}
                            >
                              🎂 Birthday{' '}
                              {filters.dobFilter.type !== 'none' && (
                                <span className="badge" style={{ backgroundColor: '#c70e2a', color: '#fff', marginLeft: '4px' }}>1</span>
                              )}
                            </button>
                            <div className="dropdown-menu p-3" style={{ minWidth: '260px' }}>
                              {/* Custom month/day */}
                              <div className="mb-2">
                                <div className="d-flex align-items-center gap-2">
                                  <input
                                    className="form-check-input"
                                    type="radio"
                                    name="dobType"
                                    id="dobCustom"
                                    checked={filters.dobFilter.type === 'custom'}
                                    onChange={() => setFilters({
                                      ...filters,
                                      dobFilter: { type: 'custom', month: 1, day: 1 },
                                    })}
                                  />
                                  <label className="form-check-label fw-semibold" htmlFor="dobCustom">
                                    Custom Date
                                  </label>
                                </div>
                                {filters.dobFilter.type === 'custom' && (
                                  <div className="d-flex gap-2 mt-1 ps-4">
                                    <select
                                      className="form-select form-select-sm"
                                      style={{ width: '80px' }}
                                      value={filters.dobFilter.month || 1}
                                      onChange={(e) => setFilters({
                                        ...filters,
                                        dobFilter: { ...filters.dobFilter, month: parseInt(e.target.value) },
                                      })}
                                    >
                                      <option value="">MM</option>
                                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                                        <option key={m} value={m}>{String(m).padStart(2, '0')}</option>
                                      ))}
                                    </select>
                                    <span style={{ color: '#999' }}>/</span>
                                    <select
                                      className="form-select form-select-sm"
                                      style={{ width: '80px' }}
                                      value={filters.dobFilter.day || 1}
                                      onChange={(e) => setFilters({
                                        ...filters,
                                        dobFilter: { ...filters.dobFilter, day: parseInt(e.target.value) },
                                      })}
                                    >
                                      <option value="">DD</option>
                                      {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                                        <option key={d} value={d}>{String(d).padStart(2, '0')}</option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                              </div>

                              <hr className="my-2" />

                              {/* Presets */}
                              <div className="d-flex flex-column gap-1">
                                <div className="form-check">
                                  <input
                                    className="form-check-input" type="radio" name="dobType" id="dobToday"
                                    checked={filters.dobFilter.type === 'today'}
                                    onChange={() => setFilters({ ...filters, dobFilter: { type: 'today' } })}
                                  />
                                  <label className="form-check-label" htmlFor="dobToday">📅 Today</label>
                                </div>
                                <div className="form-check">
                                  <input
                                    className="form-check-input" type="radio" name="dobType" id="dobThisWeek"
                                    checked={filters.dobFilter.type === 'thisWeek'}
                                    onChange={() => setFilters({ ...filters, dobFilter: { type: 'thisWeek' } })}
                                  />
                                  <label className="form-check-label" htmlFor="dobThisWeek">📆 This Week</label>
                                </div>
                                <div className="form-check">
                                  <input
                                    className="form-check-input" type="radio" name="dobType" id="dobThisMonth"
                                    checked={filters.dobFilter.type === 'thisMonth'}
                                    onChange={() => setFilters({ ...filters, dobFilter: { type: 'thisMonth' } })}
                                  />
                                  <label className="form-check-label" htmlFor="dobThisMonth">📆 This Month</label>
                                </div>
                              </div>

                              <hr className="my-2" />

                              <div className="form-check">
                                <input
                                  className="form-check-input" type="radio" name="dobType" id="dobNone"
                                  checked={filters.dobFilter.type === 'none'}
                                  onChange={() => setFilters({ ...filters, dobFilter: { type: 'none' } })}
                                />
                                <label className="form-check-label text-muted" htmlFor="dobNone">✕ No filter</label>
                              </div>
                            </div>
                          </div>

                          <div className="dropdown">
                            <button className="btn btn-sm dropdown-toggle"
                                    data-bs-toggle="dropdown"
                                    style={{ fontSize: '12px', backgroundColor: '#f8f9fa', border: '1px solid #d1d5db', borderRadius: '6px', padding: '4px 12px', color: '#333' }}>
                              Type {filters.clientType.length > 0 && (
                                <span className="badge" style={{ backgroundColor: '#c70e2a', color: '#fff', marginLeft: '4px' }}>
                                  {filters.clientType.length}
                                </span>
                              )}
                            </button>
                          <div className="dropdown-menu p-2" style={{ minWidth: '160px' }}>
                            {['Insurance', 'MMF'].map(option => (
                              <div className="form-check" key={option}>
                                <input
                                  className="form-check-input"
                                  type="checkbox"
                                  id={`type-${option}`}
                                  checked={filters.clientType.includes(option)}
                                  onChange={(e) => {
                                    if (e.target.checked) setFilters({ ...filters, clientType: [...filters.clientType, option] });
                                    else setFilters({ ...filters, clientType: filters.clientType.filter(t => t !== option) });
                                  }}
                                />
                                <label className="form-check-label" htmlFor={`type-${option}`}>{option}</label>
                              </div>
                            ))}
                          </div>
                        </div>

                          {/* Export */}
                          <button
                            className="btn"
                            onClick={handleExport}
                            disabled={!hasActiveFilters() || downloading}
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

                                {/* ---------- Table ---------- */}
                <div className="card-body">
                  {isMobile ? (
                    <div className="m-card-list">
                      {loading && <div className="m-card__empty">Loading…</div>}
                      {!loading && filteredData.length === 0 && (
                        <div className="m-card__empty">No clients found</div>
                      )}

                      {!loading && filteredData.map((client) => {
                        const displayName = client.client_name || 'N/A';
                        return (
                          <div
                            key={client.id}
                            className="m-card"
                            onClick={() => openModal('view', client)}
                          >
                            <div className="m-card__top">
                              <div className="d-flex align-items-center gap-2">
                                <span
                                  className="cell-avatar"
                                  style={{ backgroundColor: getAvatarColor(displayName) }}
                                >
                                  {getInitials(displayName)}
                                </span>
                                <div>
                                  <div style={{ fontWeight: '600', fontSize: '14px' }}>
                                    {displayName}
                                  </div>
                                  <div style={{ fontSize: '11px', color: '#888' }}>
                                    ID: {client.id_no || 'No ID'}
                                  </div>
                                </div>
                              </div>
                              <button
                                className="btn btn-sm btn-link p-0 text-muted"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openModal('view', client);
                                }}
                              >
                                <Eye size={16} />
                              </button>
                            </div>

                            <div className="m-card__meta" style={{ paddingBottom: '8px' }}>
                              <span style={{ fontSize: '13px', fontWeight: '500' }}>
                                {client.policy_count || 0} Policies
                              </span>
                              <span style={{ fontSize: '13px', color: '#666' }}>
                                {client.phone_no || 'No Phone'}
                              </span>
                            </div>

                            <div className="d-flex gap-2 flex-wrap pt-2" style={{ borderTop: '1px solid #f1f3f5' }}>
                              <span className="badge" style={{ backgroundColor: '#f8f9fa', color: '#555', padding: '4px 8px', fontSize: '11px' }}>
                                <Users size={10} className="me-1" />
                                {client.agent_name || 'No Agent'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="table-responsive app-table-wrap">
                      <Table
                        loading={loading}
                        rowClassName={rowClassName}
                        pagination={{
                          total: filteredData.length,
                          showTotal: (total, range) =>
                            `Showing ${range[0]} to ${range[1]} of ${total} clients`,
                          showSizeChanger: true,
                          onShowSizeChange: onShowSizeChange,
                          itemRender: itemRender,
                          defaultPageSize: 25,
                        }}
                        columns={columns}
                        dataSource={filteredData}
                        rowKey={(record) => record.id}
                        locale={{ emptyText: 'No clients found' }}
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

            {/* Table styles */}
      <style>{`
        /* 1. High contrast zebra stripes */
        .table-row-even > td { background-color: #ffffff !important; }
        .table-row-odd > td { background-color: #f1f5f9 !important; } 
        
        /* 2. Hover state */
        .table-row-even:hover > td { background-color: #e0e7ff !important; }
        .table-row-odd:hover > td { background-color: #e0e7ff !important; }

        /* 3. Ensure the sticky Action column has a solid background */
        .ant-table-cell-fix-right {
          background-color: inherit !important;
          z-index: 2;
        }

        /* 4. Header styling */
        .ant-table-thead > tr > th {
          background-color: #e2e8f0 !important; 
          font-weight: 600 !important;
          color: #1e293b !important;
          padding: 12px 12px !important;
          border-bottom: 2px solid #cbd5e1 !important;
        }
        
        /* 5. Cell padding */
        .ant-table-tbody > tr > td { padding: 10px 12px !important; }
        
        /* 6. Left border hover indicator */
        .ant-table-tbody > tr > td:first-child { border-left: 3px solid transparent; }
        .ant-table-tbody > tr.table-row-even:hover > td:first-child { border-left-color: #2a9d36; }
        .ant-table-tbody > tr.table-row-odd:hover > td:first-child { border-left-color: #2a9d36; }

        .avatar {
          border-radius: 50% !important;
          overflow: hidden !important;
          flex-shrink: 0 !important;
        }
        .avatar span { border-radius: 50% !important; }
      `}</style>

      {/* =====================================================================
          MODAL – View / Delete
          ===================================================================== */}
      {modalOpen && (
        <div className="modal show d-block app-modal app-modal--lg" tabIndex={-1} role="dialog">
          <div className="modal-dialog modal-dialog-centered" role="document">
            <div className="modal-content">
              <div className="modal-header app-modal__header">
                <h5 className="modal-title">{modalContent.title}</h5>
                <button type="button" className="btn-close" onClick={closeModal} />
              </div>
              <div className="modal-body">{modalContent.body}</div>
              {modalContent.footer}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AdminClients;