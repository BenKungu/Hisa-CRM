import { useState, useEffect } from 'react';
import ReactApexChart from 'react-apexcharts';
import { Link } from 'react-router-dom';
import {
  Users,
  FileText,
  DollarSign,
  CheckCircle,
  XCircle,
  Clock,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  Shield,
  Calendar,
  Layers,
  Heart,
  ArrowRight,
} from 'react-feather';
import { policyService } from '../../services/policy';
import { clientService } from '../../services/client';
import { authService } from '../../services/auth';
import Header from '../header';
import SidebarNav from '../sidebar';
import { dashboardService } from '../../services/dashboard';
import { mmfService } from '../../services/mmf';
import { omService } from '../../services/om';
import { giService } from '../../services/gi';
import { useIsMobile } from '../../hooks/useIsMobile';

// ============================================================================
// TYPES
// ============================================================================

interface Policy {
  id: string;
  policy_number: string;
  policy_status: string;
  annualised_premium: number;
  created_at: string;
  updated_at: string;
  agent_name: string;
  product_type: string;
  client_name: string;
}

interface DashboardStats {
  // ── The Book ──
  finalisedPolicies: number;
  totalRecords: number;
  currentPremium: number;
  currentSumInsured: number;

  // ── Clients ──
  totalClients: number;
  insuranceClients: number;
  mmfClients: number;
  mmfAccounts: number;

  // ── Needs Attention ──
  lapsedPolicies: number;
  lapsedArrears: number;
  lapsedRate: number;
  surrenderedPolicies: number;
  surrenderedAmount: number;
  surrenderRate: number;
  newPolicies60Days: number;
  newClients60Days: number;
  crossSellOpportunity: number;
  alfredClients: number;

  // ── Charts ──
  topAgents: { name: string; count: number; premium: number }[];
  productTypeDistribution: { name: string; value: number }[];
  monthlyTrend: { month: string; policies: number; premium: number }[];
  recentPolicies: Policy[];
  monthlyNewPolicies: { month: string; count: number }[];
}

// ============================================================================
// CONSTANTS
// ============================================================================

const COLORS = ['#2a9d36', '#fd7e14', '#c70e2a', '#0d6efd', '#6f42c1', '#17a2b8', '#F15A29', '#20c997'];

// ============================================================================
// COMPONENT
// ============================================================================

const AdminDashboard = () => {
  const isMobile = useIsMobile();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [user, setUser] = useState<any>(null);
  const [performance, setPerformance] = useState<{ years: number[]; actual: number[]; potential: number[] } | null>(null);

  const [mmfStats, setMmfStats] = useState<{ accounts: number; holderRows: number; distinctClients: number } | null>(null);
  const [omStats, setOmStats] = useState<{
    total: number; active: number; inArrears: number; activePremium: number; activeArrears: number;
    linkedClients?: number; activeAnnualPremium?: number; byStatus?: { name: string; count: number }[];
  } | null>(null);
  const [giStats, setGiStats] = useState<{
    total: number; renewals: number; newBusiness: number; linked: number; linkedClients?: number;
    totalPremium: number; renewalPremium: number; newBusinessPremium: number;
    byCategory?: { name: string; renewals: number; newBusiness: number; premium: number }[];
    byInsurer?: { name: string; count: number; premium: number }[];
    byMonth?: { month: string; type: string; count: number; premium: number }[];
  } | null>(null);
  const [reach, setReach] = useState<{
    clientsWithProducts: number; singleProvider: number; multiProvider: number;
    topCombos: { name: string; count: number }[];
  } | null>(null);

  useEffect(() => {
    const userData = authService.getCurrentUser();
    if (userData) {
      setUser(userData);
    }
  }, []);

  useEffect(() => {
  const loadPerformance = async () => {
    try {
      const res = await dashboardService.getPerformance();
      if (res.success) setPerformance(res.data);
    } catch (err) {
      console.error('Performance fetch failed:', err);
    }
  };
  loadPerformance();
}, []);

useEffect(() => {
  const loadMmfStats = async () => {
    try {
      const res = await mmfService.getMmfStats();
      if (res.success) setMmfStats(res.data);
    } catch (err) {
      console.error('MMF stats fetch failed:', err);
    }
  };
  loadMmfStats();
}, []);

useEffect(() => {
  const loadOmStats = async () => {
    try {
      const res = await omService.getOmStats();
      if (res.success) setOmStats(res.data);
    } catch (err) {
      console.error('OM stats fetch failed:', err);
    }
  };
  loadOmStats();
}, []);

useEffect(() => {
  dashboardService.getProviderReach()
    .then((res) => { if (res.success) setReach(res.data); })
    .catch((err) => console.error('Provider reach fetch failed:', err));
}, []);

useEffect(() => {
  giService.getGiStats()
    .then((res) => { if (res.success) setGiStats(res.data); })
    .catch((err) => console.error('GI stats fetch failed:', err));
}, []);

  // ==========================================================================
  // HELPERS
  // ==========================================================================

  const formatCurrency = (value: any) => {
    if (!value && value !== 0) return '0';
    const num = Number(value);
    if (isNaN(num)) return '0';
    return num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  };

  /** Compact currency, e.g., KES 289.5M, KES 6.21B, KES 890K. */
  const formatCompact = (value: any) => {
    const num = Number(value) || 0;
    if (Math.abs(num) >= 1_000_000_000) return (num / 1_000_000_000).toFixed(2) + 'B';
    if (Math.abs(num) >= 1_000_000) return (num / 1_000_000).toFixed(2) + 'M';
    if (Math.abs(num) >= 1_000) return (num / 1_000).toFixed(1) + 'K';
    return num.toLocaleString('en-US');
  };

  /** Classify a raw policy status into one of the defined buckets. */
  const cleanPolicyStatus = (status: string) => {
    if (!status) return 'Not Given';
    const lower = status.toLowerCase();
    if (lower.includes('unsuccessful')) return 'Unsuccessful';
    if (lower.includes('unverified')) return 'Unverified';
    if (lower.includes('unfinalised')) return 'Unverified';
    if (lower.includes('finalised')) return 'Finalised';
    if (lower.includes('paid') || lower.includes('active')) return 'Paid';
    if (lower.includes('surrender')) return 'Surrendered';
    if (lower.includes('lapsed')) return 'Lapsed';
    if (lower.includes('cancel')) return 'Cancelled';
    return 'Not Given';
  };

  // ==========================================================================
  // DATA LOADING
  // ==========================================================================

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const policyRes = await policyService.getPolicies();
      const clientRes = await clientService.getClients({ includeMmfOnly: true });

      if (policyRes.success && clientRes.success) {
        const policies = policyRes.data || [];
        const clients = clientRes.data || [];

        // ────────────────────────────────────────────────────────────
        // Status buckets
        // ────────────────────────────────────────────────────────────
        const finalised = policies.filter((p: any) =>
          cleanPolicyStatus(p.policy_status) === 'Finalised'
        );
        const lapsed = policies.filter((p: any) =>
          cleanPolicyStatus(p.policy_status) === 'Lapsed'
        );
        const surrendered = policies.filter((p: any) =>
          cleanPolicyStatus(p.policy_status) === 'Surrendered'
        );
        const cancelled = policies.filter((p: any) =>
          cleanPolicyStatus(p.policy_status) === 'Cancelled'
        );

        const totalPolicies = policies.length;

        // ────────────────────────────────────────────────────────────
        // The Book — Finalised only
        // ────────────────────────────────────────────────────────────
        const currentPremium = finalised.reduce((sum: number, p: any) =>
          sum + (Number(p.new_gross_premium) || 0), 0
        );
        const currentSumInsured = finalised.reduce((sum: number, p: any) =>
          sum + (Number(p.total_sum_insured) || 0), 0
        );

        // ────────────────────────────────────────────────────────────
        // Clients & MMF
        // ────────────────────────────────────────────────────────────
        const totalClients = clients.length;
        const insuranceClients = clients.filter((c: any) => (c.policy_count || 0) > 0).length;
        const mmfClients = clients.filter((c: any) => ((c as any).mmf_count || 0) > 0).length;
        const mmfAccounts = clients.reduce((sum: number, c: any) =>
          sum + (Number((c as any).mmf_count) || 0), 0
        );
        const crossSellOpportunity = clients.filter((c: any) =>
          (c.policy_count || 0) > 0 && ((c as any).mmf_count || 0) === 0
        ).length;

        // Alfred's unique clients:
          //   (a) clients with at least one policy under him, PLUS
          //   (b) every client with an MMF account (MMF is always his)
          const alfredClientIds = new Set<string>();
          policies.forEach((p: any) => {
            if ((p.agent_name || '').trim() === 'Alfred Mathu' && p.client_id) {
              alfredClientIds.add(p.client_id);
            }
          });
          clients.forEach((c: any) => {
            if ((c.mmf_count || 0) > 0) {
              alfredClientIds.add(c.id);
            }
          });
          const alfredClients = alfredClientIds.size;

        // ────────────────────────────────────────────────────────────
        // 60-day window — inception_date for new business
        // ────────────────────────────────────────────────────────────
        const sixtyDaysAgo = new Date();
        sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);

        const newPolicies60Days = policies.filter((p: any) => {
          if (!p.inception_date) return false;
          return new Date(p.inception_date) >= sixtyDaysAgo;
        }).length;

        // New clients: earliest policy's inception_date in the last 60 days.
        // MMF-only clients are excluded (no inception concept for MMF).
        const newClients60Days = clients.filter((c: any) => {
          const clientPolicies = policies.filter((p: any) =>
            p.client_id === c.id && p.inception_date
          );
          if (clientPolicies.length === 0) return false;
          const earliestInception = clientPolicies.reduce(
            (min: string, p: any) =>
              new Date(p.inception_date) < new Date(min) ? p.inception_date : min,
            clientPolicies[0].inception_date
          );
          return new Date(earliestInception) >= sixtyDaysAgo;
        }).length;

        // ────────────────────────────────────────────────────────────
        // Attrition rates (static — no time window)
        // Denominator = policies still relevant to the book
        // ────────────────────────────────────────────────────────────
        const attritionDenom =
          finalised.length + lapsed.length + surrendered.length + cancelled.length;

        const lapsedRate = attritionDenom > 0
          ? (lapsed.length / attritionDenom) * 100
          : 0;
        const surrenderRate = attritionDenom > 0
          ? (surrendered.length / attritionDenom) * 100
          : 0;

        // ────────────────────────────────────────────────────────────
        // Lapsed arrears + surrendered amount
        // ────────────────────────────────────────────────────────────
        const lapsedArrears = lapsed.reduce((sum: number, p: any) =>
          sum + (Number(p.arrears_due) || 0), 0
        );
        const surrenderedAmount = surrendered.reduce((sum: number, p: any) =>
          sum + (Number(p.surrender_amount) || 0), 0
        );

        // ────────────────────────────────────────────────────────────
        // Monthly trend (uses inception_date)
        // ────────────────────────────────────────────────────────────
        const monthlyTrend = getMonthlyTrend(policies);
        /** Count policies started per month for the last 12 months (by inception_date). */
        const getMonthlyNewPolicies = (policies: any[]) => {
          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          const result: { month: string; count: number }[] = [];

          const now = new Date();
          for (let i = 11; i >= 0; i--) {
            const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const year = date.getFullYear();
            const monthIdx = date.getMonth();
            const label = `${months[monthIdx]} '${String(year).slice(-2)}`;

            const count = policies.filter((p: any) => {
              if (!p.inception_date) return false;
              const d = new Date(p.inception_date);
              return d.getFullYear() === year && d.getMonth() === monthIdx;
            }).length;

            result.push({ month: label, count });
          }
          return result;
        };

        const monthlyNewPolicies = getMonthlyNewPolicies(policies);

        // ────────────────────────────────────────────────────────────
        // business distribution (policies + MMF as a segment)
        // ────────────────────────────────────────────────────────────
        const productTypeMap = new Map();
        policies.forEach((p: any) => {
          const type = p.product_type || 'Uncategorized';
          productTypeMap.set(type, (productTypeMap.get(type) || 0) + 1);
        });
        const productTypeDistribution = Array.from(productTypeMap.entries())
          .map(([name, value]) => ({ name, value: value as number }))
          .sort((a, b) => b.value - a.value);

        if (mmfAccounts > 0) {
          productTypeDistribution.push({ name: 'Money Market Fund', value: mmfAccounts });
        }

        // ────────────────────────────────────────────────────────────
        // Top agents
        // ────────────────────────────────────────────────────────────
        const agentMap = new Map();
        policies.forEach((p: any) => {
          const name = p.agent_name || 'Unknown';
          if (!agentMap.has(name)) {
            agentMap.set(name, { name, count: 0, premium: 0 });
          }
          agentMap.get(name).count++;
          agentMap.get(name).premium += Number(p.annualised_premium) || 0;
        });
        const topAgents = Array.from(agentMap.values())
          .sort((a, b) => b.premium - a.premium)
          .slice(0, 5);

        // ────────────────────────────────────────────────────────────
        // Recent activity (by updated_at)
        // ────────────────────────────────────────────────────────────
        const recentPolicies = policies
          .sort((a: any, b: any) =>
            new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
          )
          .slice(0, 5);

        setStats({
          // The Book
          finalisedPolicies: finalised.length,
          totalRecords: totalPolicies,
          currentPremium,
          currentSumInsured,

          // Clients
          totalClients,
          insuranceClients,
          mmfClients,
          mmfAccounts,

          // Needs Attention
          lapsedPolicies: lapsed.length,
          lapsedArrears,
          lapsedRate,
          surrenderedPolicies: surrendered.length,
          surrenderedAmount,
          surrenderRate,
          newPolicies60Days,
          newClients60Days,
          crossSellOpportunity,
          alfredClients,

          // Charts
          topAgents,
          productTypeDistribution,
          monthlyTrend,
          recentPolicies,
          monthlyNewPolicies,
        });
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  /** Build monthly counts + premium for the last 6 months, based on inception_date. */
  const getMonthlyTrend = (policies: any[]) => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const result: { month: string; policies: number; premium: number }[] = [];

    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthName = months[date.getMonth()];

      const monthPolicies = policies.filter((p: any) => {
        if (!p.inception_date) return false;
        const inception = new Date(p.inception_date);
        return inception.getMonth() === date.getMonth() &&
               inception.getFullYear() === date.getFullYear();
      });

      const count = monthPolicies.length;
      const premium = monthPolicies.reduce((sum: number, p: any) =>
        sum + (Number(p.new_gross_premium) || 0), 0
      );

      result.push({
        month: monthName,
        policies: count,
        premium: premium,
      });
    }
    return result;
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  // ==========================================================================
  // CHART OPTIONS
  // ==========================================================================

  const performanceChartOptions = {
  chart: {
    type: 'line' as const,
    height: 320,
    toolbar: { show: false },
    zoom: { enabled: false },
    fontFamily: 'inherit',
  },
  dataLabels: { enabled: false },
  stroke: { curve: 'smooth' as const, width: 3 },
  colors: ['#c70e2a', '#2a9d36'],
  markers: { size: 5, strokeWidth: 0 },
  xaxis: {
    categories: performance?.years || [],
    labels: { style: { fontSize: '11px', colors: '#999' } },
    axisBorder: { show: false },
    axisTicks: { show: false },
  },
  yaxis: {
    labels: {
      formatter: (val: number) => `KES ${formatCompact(val)}`,
      style: { fontSize: '11px', colors: '#999' },
    },
  },
  legend: {
    position: 'top' as const,
    horizontalAlign: 'right' as const,
    fontSize: '12px',
    labels: { colors: '#666' },
  },
  tooltip: {
    y: { formatter: (val: number) => `KES ${formatCurrency(val)}` },
  },
  grid: {
    borderColor: '#f0f0f0',
    strokeDashArray: 4,
    padding: { left: 8, right: 8 },
  },
};

  // ==========================================================================
  // PORTFOLIO ACROSS PROVIDERS
  // ==========================================================================

  const OM_STATUS_COLORS: Record<string, string> = {
    'Active': '#2a9d36', 'Paid up': '#0284c7', 'At risk': '#d97706',
    'Encashed': '#6f42c1', 'Cancelled': '#c70e2a', 'Expired / other': '#94a3b8',
  };
  const omHealth = (omStats?.byStatus || []).filter((b) => b.count > 0);

  const providerPremium = [
    { name: 'ABSA', value: stats?.currentPremium || 0, color: '#c70e2a' },
    { name: 'Old Mutual Life', value: omStats?.activeAnnualPremium || 0, color: '#2a9d36' },
    { name: 'GI & Medical', value: giStats?.totalPremium || 0, color: '#0d6efd' },
  ];
  const providerPremiumTotal = providerPremium.reduce((a, b) => a + b.value, 0);

  const providerPremiumMax = Math.max(...providerPremium.map((p) => p.value), 0);
  const providerBarOptions = {
    chart: { type: 'bar' as const, toolbar: { show: false }, fontFamily: 'inherit' },
    plotOptions: {
      bar: {
        horizontal: true, distributed: true, borderRadius: 4, barHeight: '55%',
        dataLabels: { position: 'top' }, // value sits at the end of the bar
      },
    },
    colors: providerPremium.map((p) => p.color),
    xaxis: {
      categories: providerPremium.map((p) => p.name),
      // Values are printed on the bars, so the crowded axis numbers are dropped
      labels: { show: false },
      axisTicks: { show: false },
      axisBorder: { show: false },
      // Head-room so the label after the longest bar isn't cut off
      max: providerPremiumMax > 0 ? providerPremiumMax * 1.45 : undefined,
    },
    yaxis: { labels: { style: { colors: '#555', fontSize: '12px' } } },
    dataLabels: {
      enabled: true,
      formatter: (v: any) => `KES ${formatCompact(v)}`,
      offsetX: 8,
      textAnchor: 'start' as const, // label starts just past the bar end, so small bars stay readable
      style: { fontSize: '11px', fontWeight: 600, colors: ['#374151'] },
    },
    legend: { show: false },
    grid: { borderColor: '#f1f1f1', xaxis: { lines: { show: false } } },
    tooltip: { y: { formatter: (v: any) => `KES ${formatCurrency(v)}` } },
  };

  const omHealthOptions = {
    chart: { type: 'donut' as const, toolbar: { show: false }, fontFamily: 'inherit' },
    labels: omHealth.map((b) => b.name),
    colors: omHealth.map((b) => OM_STATUS_COLORS[b.name] || '#6c757d'),
    legend: { position: 'bottom' as const, fontSize: '12px', labels: { colors: '#666' }, markers: { size: 4 } },
    dataLabels: { enabled: false },
    plotOptions: {
      pie: {
        donut: {
          size: '68%',
          labels: {
            show: true,
            total: {
              show: true, label: 'OM policies', fontSize: '12px', color: '#999',
              formatter: (w: any) => String(w.globals.seriesTotals.reduce((a: number, b: number) => a + b, 0)),
            },
            value: { fontSize: '20px', fontWeight: 700, color: '#333' },
          },
        },
      },
    },
  };

  const giMix = giStats?.byCategory || [];
  const giMixOptions = {
    chart: { type: 'bar' as const, stacked: true, toolbar: { show: false }, fontFamily: 'inherit' },
    plotOptions: { bar: { horizontal: true, borderRadius: 3, barHeight: '55%' } },
    colors: ['#0d6efd', '#2a9d36'],
    xaxis: { categories: giMix.map((c) => c.name), labels: { style: { colors: '#999', fontSize: '11px' } } },
    yaxis: { labels: { style: { colors: '#555', fontSize: '12px' } } },
    dataLabels: { enabled: true, style: { fontSize: '11px' } },
    legend: { position: 'bottom' as const, fontSize: '12px', labels: { colors: '#666' }, markers: { size: 4 } },
    grid: { borderColor: '#f1f1f1' },
    tooltip: {
      y: {
        formatter: (v: any, { dataPointIndex }: any) =>
          `${v} · KES ${formatCompact(giMix[dataPointIndex]?.premium || 0)} premium (category)`,
      },
    },
  };

  const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

  // GI renewals due this month and next (months as written in the workbook, e.g. "November")
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monthIdx = new Date().getMonth();
  const thisMonth = MONTHS[monthIdx];
  const nextMonth = MONTHS[(monthIdx + 1) % 12];
  const renewalRows = (giStats?.byMonth || []).filter((m) => m.type === 'RENEWAL');
  const renewalsIn = (month: string) => renewalRows.filter((m) => m.month === month);
  const dueNow = renewalsIn(thisMonth).reduce((a, m) => a + m.count, 0);
  const dueNowPremium = renewalsIn(thisMonth).reduce((a, m) => a + m.premium, 0);
  const dueNext = renewalsIn(nextMonth).reduce((a, m) => a + m.count, 0);
  const renewalsTotal = renewalRows.reduce((a, m) => a + m.count, 0);
  const renewalsToDate = renewalRows
    .filter((m) => MONTHS.indexOf(m.month) >= 0 && MONTHS.indexOf(m.month) <= monthIdx)
    .reduce((a, m) => a + m.count, 0);
  const topCombo = reach?.topCombos?.[0];

  const providerTiles = [
    {
      key: 'reach', label: 'Clients Across Providers', color: '#2c3e8f', bg: '#e0e7ff', icon: <Layers size={18} color="#2c3e8f" />,
      to: '/clients',
      value: reach?.multiProvider || 0, valueLabel: 'on 2+ providers',
      line: topCombo ? `Top mix: ${topCombo.name} (${topCombo.count})` : 'No clients on more than one provider yet',
      bar: pct(reach?.multiProvider || 0, reach?.clientsWithProducts || 0),
      barLabel: `${pct(reach?.multiProvider || 0, reach?.clientsWithProducts || 0)}% of ${reach?.clientsWithProducts || 0} clients · ${reach?.singleProvider || 0} hold one provider only`,
    },
    {
      key: 'om', label: 'Old Mutual Life', color: '#2a9d36', bg: '#eaf7ed', icon: <Shield size={18} color="#2a9d36" />,
      to: '/om-policies',
      value: omStats?.active || 0, valueLabel: 'active policies',
      line: `KES ${formatCompact(omStats?.activeAnnualPremium)} annual premium · ${omStats?.linkedClients || 0} clients linked`,
      bar: pct(omStats?.active || 0, omStats?.total || 0),
      barLabel: `${pct(omStats?.active || 0, omStats?.total || 0)}% of ${omStats?.total || 0} policies active`,
    },
    {
      key: 'gi', label: 'GI & Medical', color: '#0d6efd', bg: '#dbeafe', icon: <Heart size={18} color="#0d6efd" />,
      to: '/gi-policies',
      value: giStats?.total || 0, valueLabel: 'entries',
      line: `${giStats?.renewals || 0} renewals · ${giStats?.newBusiness || 0} new · KES ${formatCompact(giStats?.totalPremium)}`,
      bar: pct(giStats?.linked || 0, giStats?.total || 0),
      barLabel: `${pct(giStats?.linked || 0, giStats?.total || 0)}% linked to CRM clients`,
    },
    {
      key: 'renewals', label: `GI Renewals Due · ${thisMonth}`, color: '#d97706', bg: '#fff3e0', icon: <Calendar size={18} color="#d97706" />,
      to: '/gi-policies',
      value: dueNow, valueLabel: dueNow === 1 ? 'renewal' : 'renewals',
      line: `KES ${formatCompact(dueNowPremium)} premium · ${dueNext} due in ${nextMonth}`,
      bar: pct(renewalsToDate, renewalsTotal),
      barLabel: `${renewalsToDate} of ${renewalsTotal} renewals for the year fall by end of ${thisMonth}`,
    },
  ];

  const pieChartOptions = {
    chart: {
      type: 'donut' as const,
      height: 280,
      toolbar: { show: false },
      fontFamily: 'inherit',
    },
    labels: stats?.productTypeDistribution.map(d => d.name) || [],
    colors: COLORS,
    legend: {
      position: 'bottom' as const,
      fontSize: '12px',
      labels: { colors: '#666' },
      markers: { size: 4 },
      itemMargin: { horizontal: 8, vertical: 2 },
    },
    dataLabels: { enabled: false },
    plotOptions: {
      pie: {
        donut: {
          size: '68%',
          labels: {
            show: true,
            total: {
              show: true,
              label: 'Total',
              fontSize: '12px',
              color: '#999',
              formatter: (w: any) =>
                String(w.globals.seriesTotals.reduce((a: number, b: number) => a + b, 0)),
            },
            value: {
              fontSize: '20px',
              fontWeight: 700,
              color: '#333',
            },
          },
        },
      },
    },
    tooltip: {
      y: {
        formatter: (val: number) => `${val} policies`,
      },
    },
  };

  const barChartOptions = {
  chart: {
    type: 'bar' as const,
    height: 350,
    toolbar: { show: false },
    fontFamily: 'inherit',
  },
  plotOptions: {
    bar: {
      borderRadius: 4,
      horizontal: false,
      columnWidth: '35%',
      distributed: false,
    },
  },
  dataLabels: { enabled: false },
  colors: ['#2a9d36'],
  xaxis: {
    categories: stats?.monthlyNewPolicies.map(d => d.month) || [],
    labels: {
      style: { fontSize: '10px', colors: '#999' },
      rotate: 0,
      trim: true,
    },
    axisBorder: { show: false },
    axisTicks: { show: false },
  },
  yaxis: {
    labels: {
      formatter: (val: number) => `${val}`,
      style: { fontSize: '11px', colors: '#999' },
    },
    tickAmount: 5,
  },
  tooltip: {
    y: {
      formatter: (val: number) => `${val} policies`,
    },
  },
  grid: {
    borderColor: '#f0f0f0',
    strokeDashArray: 4,
    position: 'back' as const,
  },
};

  // ==========================================================================
  // LOADING / ERROR STATES
  // ==========================================================================

  if (loading) {
    return (
      <>
        <Header />
        <SidebarNav />
        <div className="page-wrapper">
          <div className="content container-fluid">
            <div className="text-center" style={{ padding: '60px 0' }}>
              <div className="spinner-border text-primary" role="status">
                <span className="visually-hidden">Loading...</span>
              </div>
              <p className="mt-3">Loading dashboard data...</p>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (error) {
    return (
      <>
        <Header />
        <SidebarNav />
        <div className="page-wrapper">
          <div className="content container-fluid">
            <div className="alert alert-danger">{error}</div>
          </div>
        </div>
      </>
    );
  }

  if (!stats) return null;

  // ==========================================================================
  // RENDER
  // ==========================================================================

  return (
    <>
      <Header />
      <SidebarNav />
      <div className="page-wrapper">
        <div className="content container-fluid">

          {/* Page Header */}
          <div className="page-header">
            <div className="row">
              <div className="col-sm-12">
                <h3 className="page-title">
                  👋 Welcome back,{' '}
                  <span style={{ color: '#c70e2a', fontWeight: '700' }}>
                    {user?.firstName || user?.first_name || 'Admin'}
                  </span>{' '}
                  🎉
                </h3>
                <ul className="breadcrumb">
                  <li className="breadcrumb-item active">Hisa CRM Dashboard</li>
                </ul>
              </div>
            </div>
          </div>

          {/* ===== ROW 1 – THE BOOK ===== */}
          <div className="row" style={{ marginBottom: '20px' }}>

            {/* Absa Active Policies */}
            <div className="col-xl-3 col-sm-6 col-12 mb-3">
              <div className="kpi-card h-100">
                <div className="card-body kpi-body">
                  <div className="d-flex justify-content-between align-items-start">
                    <div>
                      <span className="kpi-label">Absa active policies</span>
                      <h3 className="kpi-value" style={{ color: '#2a9d36' }}>
                        {stats.finalisedPolicies}
                      </h3>
                    </div>
                    <div className="kpi-icon" style={{ background: 'linear-gradient(135deg, #e8f5e9 0%, #c8e6c9 100%)' }}>
                      <FileText size={20} color="#2a9d36" />
                    </div>
                  </div>
                  <div className="mt-2">
                    <span className="kpi-sub">of {stats.totalRecords} total records</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Total Current Premium + Sum Insured */}
            <div className="col-xl-3 col-sm-6 col-12 mb-3">
              <div className="kpi-card h-100">
                <div className="card-body kpi-body">
                  <div className="d-flex justify-content-between align-items-start">
                    <div style={{ flex: 1 }}>
                      <span className="kpi-label">Total Current Premium</span>
                      <div
                        className="kpi-value-money"
                        style={{ color: '#856404' }}
                        title={`KES ${formatCurrency(stats.currentPremium)}`}
                      >
                        <span style={{ fontSize: '13px', fontWeight: '400' }}>KES</span>{' '}
                        {formatCompact(stats.currentPremium)}
                      </div>
                    </div>
                    <div className="kpi-icon" style={{ background: 'linear-gradient(135deg, #fff8e1 0%, #ffe082 100%)' }}>
                      <DollarSign size={20} color="#856404" />
                    </div>
                  </div>
                  <div className="mt-2">
                    <span className="kpi-sub">
                      Sum Insured:{' '}
                      <span
                        style={{ color: '#856404', fontWeight: '600' }}
                        title={`KES ${formatCurrency(stats.currentSumInsured)}`}
                      >
                        KES {formatCompact(stats.currentSumInsured)}
                      </span>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Total Hisa Clients */}
            <div className="col-xl-3 col-sm-6 col-12 mb-3">
              <div className="kpi-card h-100">
                <div className="card-body kpi-body">
                  <div className="d-flex justify-content-between align-items-start">
                    <div>
                      <span className="kpi-label">Total Hisa Clients</span>
                      <h3 className="kpi-value" style={{ color: '#0d6efd' }}>
                        {stats.totalClients}
                      </h3>
                    </div>
                    <div className="kpi-icon" style={{ background: 'linear-gradient(135deg, #e3f2fd 0%, #90caf9 100%)' }}>
                      <Users size={20} color="#0d6efd" />
                    </div>
                  </div>
                  <div className="mt-2">
                  <span className="kpi-sub">
                    {stats.alfredClients} Alfred's clients ·{' '}
                    {stats.totalClients > 0
                      ? `${((stats.alfredClients / stats.totalClients) * 100).toFixed(1)}%`
                      : '0%'} of book
                  </span>
                </div>
                </div>
              </div>
            </div>

            {/* MMF Accounts */}
            <div className="col-xl-3 col-sm-6 col-12 mb-3">
              <div className="kpi-card h-100">
                <div className="card-body kpi-body">
                  <div className="d-flex justify-content-between align-items-start">
                    <div>
                      <span className="kpi-label">Old Mutual · MMF Accounts</span>
                      <h3 className="kpi-value" style={{ color: '#6f42c1' }}>
                        {mmfStats?.accounts ?? 0}
                      </h3>
                    </div>
                    <div className="kpi-icon" style={{ background: 'linear-gradient(135deg, #f3e8ff 0%, #d8b4fe 100%)' }}>
                      <DollarSign size={20} color="#6f42c1" />
                    </div>
                  </div>
                  <span className="kpi-sub d-block">
                    {mmfStats?.accounts ?? 0} accounts held by {mmfStats?.distinctClients ?? 0} clients
                  </span>
                  {omStats && omStats.total > 0 && (
                    <Link to="/om-policies" className="kpi-sub d-block mt-1">
                      OM life policies: <strong>{omStats.active}</strong> active of {omStats.total}
                    </Link>
                  )}
                </div>
              </div>
            </div>

          </div>

          {/* ===== ROW 2 – NEEDS ATTENTION ===== */}
          <div className="row" style={{ marginBottom: '20px' }}>

            {/* Lapsed Arrears */}
            <div className="col-xl-3 col-sm-6 col-12 mb-3">
              <div className="kpi-card h-100" style={{ borderLeft: '4px solid #d97706' }}>
                <div className="card-body kpi-body">
                  <div className="d-flex justify-content-between align-items-start">
                    <div style={{ flex: 1 }}>
                      <span className="kpi-label">Lapsed Arrears</span>
                      <div
                        className="kpi-value-money"
                        style={{ color: '#d97706' }}
                        title={`KES ${formatCurrency(stats.lapsedArrears)}`}
                      >
                        <span style={{ fontSize: '12px', fontWeight: '400' }}>KES</span>{' '}
                        {formatCompact(stats.lapsedArrears)}
                      </div>
                    </div>
                    <div className="kpi-icon" style={{ background: 'linear-gradient(135deg, #fff8e1 0%, #ffcc80 100%)' }}>
                      <AlertCircle size={20} color="#d97706" />
                    </div>
                  </div>
                  <div className="mt-2">
                    <span className="kpi-sub d-block">
                      {stats.lapsedPolicies} lapsed · {stats.lapsedRate.toFixed(1)}% of book
                    </span>
                    {omStats && omStats.inArrears > 0 && (
                      <Link to="/om-policies" className="kpi-sub d-block mt-1" title={`KES ${formatCurrency(omStats.activeArrears)}`}>
                        Old Mutual: KES {formatCompact(omStats.activeArrears)} on {omStats.inArrears} active policies
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Absa Surrendered */}
            <div className="col-xl-3 col-sm-6 col-12 mb-3">
              <div className="kpi-card h-100" style={{ borderLeft: '4px solid #6f42c1' }}>
                <div className="card-body kpi-body">
                  <div className="d-flex justify-content-between align-items-start">
                    <div>
                      <span className="kpi-label">Absa Surrendered</span>
                      <h3 className="kpi-value" style={{ color: '#6f42c1' }}>
                        {stats.surrenderedPolicies}
                      </h3>
                    </div>
                    <div className="kpi-icon" style={{ background: 'linear-gradient(135deg, #f3e8ff 0%, #d8b4fe 100%)' }}>
                      <TrendingDown size={20} color="#6f42c1" />
                    </div>
                  </div>
                  <div className="mt-2">
                    <span
                      className="kpi-sub"
                      title={`KES ${formatCurrency(stats.surrenderedAmount)} lost`}
                    >
                      KES {formatCompact(stats.surrenderedAmount)} lost ·{' '}
                      {stats.surrenderRate.toFixed(1)}% of book
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* New Business Last 60 days */}
            <div className="col-xl-3 col-sm-6 col-12 mb-3">
              <div className="kpi-card h-100" style={{ borderLeft: '4px solid #2a9d36' }}>
                <div className="card-body kpi-body">
                  <div className="d-flex justify-content-between align-items-start">
                    <div>
                      <span className="kpi-label">New Business Last 60 days</span>
                      <h3 className="kpi-value" style={{ color: '#2a9d36' }}>
                        +{stats.newPolicies60Days}
                      </h3>
                    </div>
                    <div className="kpi-icon" style={{ background: 'linear-gradient(135deg, #e8f5e9 0%, #c8e6c9 100%)' }}>
                      <TrendingUp size={20} color="#2a9d36" />
                    </div>
                  </div>
                  <div className="mt-2">
                    <span className="kpi-sub">
                      +{stats.newPolicies60Days} policies · +{stats.newClients60Days} clients
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Cross-sell Opportunity */}
            <div className="col-xl-3 col-sm-6 col-12 mb-3">
              <div className="kpi-card h-100" style={{ borderLeft: '4px solid #6f42c1' }}>
                <div className="card-body kpi-body">
                  <div className="d-flex justify-content-between align-items-start">
                    <div>
                      <span className="kpi-label">Cross-sell</span>
                      <h3 className="kpi-value" style={{ color: '#6f42c1' }}>
                        {stats.crossSellOpportunity}
                      </h3>
                    </div>
                    <div className="kpi-icon" style={{ background: 'linear-gradient(135deg, #f3e8ff 0%, #d8b4fe 100%)' }}>
                      <Users size={20} color="#6f42c1" />
                    </div>
                  </div>
                  <div className="mt-2">
                    <span className="kpi-sub">
                      {stats.insuranceClients > 0
                        ? `${((stats.crossSellOpportunity / stats.insuranceClients) * 100).toFixed(1)}% of insurance clients without MMF`
                        : 'No insurance clients yet'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* ===== PORTFOLIO ACROSS PROVIDERS ===== */}
          <div className="d-flex align-items-center justify-content-between mb-2">
            <h5 className="portfolio-heading mb-0">Portfolio across providers</h5>
            <Link to="/policy-types" className="kpi-sub">All products <ArrowRight size={12} /></Link>
          </div>
          <div className="row" style={{ marginBottom: '8px' }}>
            {providerTiles.map((t) => (
              <div key={t.key} className="col-xl-3 col-sm-6 col-12 mb-3">
                <Link to={t.to} className="text-reset text-decoration-none">
                  <div className="kpi-card provider-tile h-100" style={{ borderTop: `3px solid ${t.color}` }}>
                    <div className="card-body kpi-body">
                      <div className="d-flex align-items-center gap-2 mb-2">
                        <span className="provider-tile__icon" style={{ backgroundColor: t.bg }}>{t.icon}</span>
                        <span className="kpi-label mb-0">{t.label}</span>
                      </div>
                      <div className="d-flex align-items-baseline gap-2">
                        <h3 className="kpi-value" style={{ color: t.color }}>{formatCurrency(t.value)}</h3>
                        <span className="kpi-sub">{t.valueLabel}</span>
                      </div>
                      <span className="kpi-sub d-block mt-1">{t.line}</span>
                      <div className="provider-tile__bar mt-3">
                        <div style={{ width: `${t.bar}%`, backgroundColor: t.color }} />
                      </div>
                      <span className="kpi-sub d-block mt-1">{t.barLabel}</span>
                    </div>
                  </div>
                </Link>
              </div>
            ))}
          </div>

          <div className="row" style={{ marginBottom: '20px' }}>
            {/* Premium by provider */}
            <div className="col-lg-4 col-md-6 col-12 mb-3">
              <div className="kpi-card kpi-card--chart h-100">
                <div className="card-header kpi-card-header">
                  <h4 className="card-title">Annual Premium by Provider</h4>
                  <p className="text-muted" style={{ fontSize: '12px', marginBottom: 0 }}>
                    KES {formatCompact(providerPremiumTotal)} across ABSA, Old Mutual and GI
                  </p>
                </div>
                <div className="card-body kpi-chart-body">
                  {providerPremiumTotal > 0 ? (
                    <ReactApexChart
                      options={providerBarOptions}
                      series={[{ name: 'Premium', data: providerPremium.map((p) => Math.round(p.value)) }]}
                      type="bar"
                      height={isMobile ? 220 : 260}
                    />
                  ) : (
                    <div className="text-center text-muted py-4">No premium data</div>
                  )}
                </div>
              </div>
            </div>

            {/* Old Mutual book health */}
            <div className="col-lg-4 col-md-6 col-12 mb-3">
              <div className="kpi-card kpi-card--chart h-100">
                <div className="card-header kpi-card-header">
                  <h4 className="card-title">Old Mutual Book Health</h4>
                  <p className="text-muted" style={{ fontSize: '12px', marginBottom: 0 }}>
                    {omStats && omStats.inArrears > 0
                      ? `${omStats.inArrears} active in arrears · KES ${formatCompact(omStats.activeArrears)}`
                      : 'Policies by status reason'}
                  </p>
                </div>
                <div className="card-body kpi-chart-body">
                  {omHealth.length > 0 ? (
                    <ReactApexChart
                      options={omHealthOptions}
                      series={omHealth.map((b) => b.count)}
                      type="donut"
                      height={isMobile ? 260 : 270}
                    />
                  ) : (
                    <div className="text-center text-muted py-4">No Old Mutual data</div>
                  )}
                </div>
              </div>
            </div>

            {/* GI & Medical mix */}
            <div className="col-lg-4 col-md-12 col-12 mb-3">
              <div className="kpi-card kpi-card--chart h-100">
                <div className="card-header kpi-card-header">
                  <h4 className="card-title">GI &amp; Medical Mix</h4>
                  <p className="text-muted" style={{ fontSize: '12px', marginBottom: 0 }}>
                    {giStats?.byInsurer && giStats.byInsurer.length > 0
                      ? `Top insurer: ${giStats.byInsurer[0].name} (${giStats.byInsurer[0].count} of ${giStats.total})`
                      : 'Renewals vs new business by category'}
                  </p>
                </div>
                <div className="card-body kpi-chart-body">
                  {giMix.length > 0 ? (
                    <ReactApexChart
                      options={giMixOptions}
                      series={[
                        { name: 'Renewals', data: giMix.map((c) => c.renewals) },
                        { name: 'New business', data: giMix.map((c) => c.newBusiness) },
                      ]}
                      type="bar"
                      height={isMobile ? 240 : 270}
                    />
                  ) : (
                    <div className="text-center text-muted py-4">No GI &amp; Medical data</div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* ===== CHARTS ROW ===== */}
          <div className="row" style={{ marginBottom: '20px' }}>

            <div className="col-md-12 col-lg-7 mb-3">
              <div className="kpi-card kpi-card--chart h-100">
                <div className="card-header kpi-card-header">
                  <h4 className="card-title">Annual Performance</h4>
                  <p className="text-muted" style={{ fontSize: '12px', marginBottom: 0 }}>
                    Actual collected vs expected (no lapse / no surrender)
                  </p>
                </div>
                <div className="card-body kpi-chart-body">
                  {performance && performance.years.length > 0 ? (
                    <ReactApexChart
                      options={performanceChartOptions}
                      series={[
                        { name: 'Actual Collected', data: performance.actual },
                        { name: 'If No Lapse/Surrender', data: performance.potential },
                      ]}
                      type="line"
                      height={isMobile ? 240 : 320}
                    />
                  ) : (
                    <div className="text-center text-muted py-4">No performance data</div>
                  )}
                </div>
              </div>
            </div>

            {/* Business Distribution */}
            <div className="col-md-12 col-lg-5 mb-3">
              <div className="kpi-card kpi-card--chart h-100">
                <div className="card-header kpi-card-header">
                  <h4 className="card-title">Business Distribution</h4>
                  <p className="text-muted" style={{ fontSize: '12px', marginBottom: 0 }}>
                    Policies + MMF accounts
                  </p>
                </div>
                <div className="card-body kpi-chart-body">
                  {stats.productTypeDistribution.length > 0 ? (
                    <ReactApexChart
                      options={pieChartOptions}
                      series={stats.productTypeDistribution.map(d => d.value)}
                      type="donut"
                      height={isMobile ? 260 : 280}
                    />
                  ) : (
                    <div className="text-center text-muted py-4">No data available</div>
                  )}
                </div>
              </div>
            </div>

          </div>

          {/* ===== TOP AGENTS & RECENT ACTIVITY ===== */}
          <div className="row" style={{ marginBottom: '20px' }}>

            {/* Top Agents */}
            <div className="col-md-12 col-lg-7 mb-3">
              <div className="kpi-card kpi-card--chart h-100">
                <div className="card-header kpi-card-header">
                  <h4 className="card-title">New Business Momentum</h4>
                    <p className="text-muted" style={{ fontSize: '12px', marginBottom: 0 }}>
                      Policies started per month (last 12 months)
                    </p>
                </div>
                <div className="card-body kpi-chart-body kpi-chart-body--tight">
                  {stats.monthlyNewPolicies.length > 0 ? (
                    <ReactApexChart
                      options={barChartOptions}
                      series={[{ name: 'New Policies', data: stats.monthlyNewPolicies.map(d => d.count) }]}
                      type="bar"
                      height={isMobile ? 240 : 320}
                    />
                  ) : (
                    <div className="text-center text-muted py-4">No data available</div>
                  )}
                </div>
              </div>
            </div>

            {/* Recent Activity */}
            <div className="col-md-12 col-lg-5 mb-3">
              <div className="kpi-card kpi-card--chart h-100">
                <div className="card-header kpi-card-header">
                  <h4 className="card-title">Recent Activity</h4>
                  <p className="text-muted" style={{ fontSize: '12px', marginBottom: 0 }}>
                    Latest policy updates
                  </p>
                </div>
                <div className="card-body kpi-chart-body kpi-chart-body--scroll">
                  {stats.recentPolicies.map((policy, index) => (
                    <div
                      key={index}
                      className="d-flex align-items-start mb-2 pb-2"
                      style={{
                        borderBottom: index < stats.recentPolicies.length - 1 ? '1px solid #f0f0f0' : 'none',
                      }}
                    >
                      <div className="flex-shrink-0 me-3">
                        <div
                          className="rounded-circle d-flex align-items-center justify-content-center"
                          style={{
                            width: '32px',
                            height: '32px',
                            backgroundColor:
                              policy.policy_status?.toLowerCase().includes('finalised') ? '#e8f5e9' :
                              policy.policy_status?.toLowerCase().includes('cancelled') ? '#fde8ea' :
                              policy.policy_status?.toLowerCase().includes('unfinalised') ? '#fff3cd' :
                              '#e3f2fd',
                          }}
                        >
                          {policy.policy_status?.toLowerCase().includes('finalised') && <CheckCircle size={14} color="#2a9d36" />}
                          {policy.policy_status?.toLowerCase().includes('cancelled') && <XCircle size={14} color="#c70e2a" />}
                          {policy.policy_status?.toLowerCase().includes('unfinalised') && <Clock size={14} color="#fd7e14" />}
                          {!policy.policy_status?.toLowerCase().includes('finalised') &&
                           !policy.policy_status?.toLowerCase().includes('cancelled') &&
                           !policy.policy_status?.toLowerCase().includes('unfinalised') &&
                           <FileText size={14} color="#0d6efd" />}
                        </div>
                      </div>
                      <div className="flex-grow-1" style={{ minWidth: 0 }}>
                        <div className="d-flex justify-content-between align-items-start">
                          <span style={{ fontWeight: '500', fontSize: '12px' }}>{policy.policy_number}</span>
                          <span style={{ fontSize: '10px', color: '#999', whiteSpace: 'nowrap', marginLeft: '8px' }}>
                            {policy.updated_at ? new Date(policy.updated_at).toLocaleDateString() : 'N/A'}
                          </span>
                        </div>
                        <div style={{ fontSize: '11px', color: '#666' }}>
                          {policy.client_name || 'Unknown Client'}
                        </div>
                        <div style={{ fontSize: '11px', marginTop: '1px' }}>
                          <span
                            className={`badge ${
                              policy.policy_status?.toLowerCase().includes('finalised') ? 'bg-success' :
                              policy.policy_status?.toLowerCase().includes('cancelled') ? 'bg-danger' :
                              policy.policy_status?.toLowerCase().includes('unfinalised') ? 'bg-warning text-dark' :
                              'bg-secondary'
                            }`}
                            style={{ fontSize: '9px' }}
                          >
                            {policy.policy_status || 'N/A'}
                          </span>
                          <span className="ms-2" style={{ color: '#2a9d36', fontWeight: '500', fontSize: '11px' }}>
                            KES {formatCurrency(policy.annualised_premium)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                  {stats.recentPolicies.length === 0 && (
                    <div className="text-center text-muted py-4">No recent activity</div>
                  )}
                </div>
              </div>
            </div>

          </div>

        </div>
      </div>

      {/* ====================================================================
          CARD STYLING — subtle elevation + hover lift
          No layout or sizing changes; only visual polish.
          ==================================================================== */}
      <style>{`
        .kpi-card {
          background: #ffffff;
          border: 1px solid #f0f0f0;
          border-radius: 12px;
          box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04);
          transition: box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease;
        }

        .kpi-card:hover {
          box-shadow: 0 6px 16px rgba(16, 24, 40, 0.08);
          transform: translateY(-1px);
          border-color: #e9ecef;
        }

        .kpi-label {
          display: block;
          font-size: 13px;
          color: #6b7280;
          font-weight: 500;
          letter-spacing: 0.1px;
        }

        .kpi-value {
          margin: 0;
          font-size: 28px;
          font-weight: 700;
          line-height: 1.15;
          letter-spacing: -0.5px;
        }

        .kpi-value-money {
          font-size: 22px;
          font-weight: 700;
          line-height: 1.2;
          letter-spacing: -0.4px;
        }

        .kpi-sub {
          font-size: 12px;
          color: #9ca3af;
          font-weight: 500;
        }

        .kpi-icon {
          width: 46px;
          height: 46px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .kpi-card-header {
          background: transparent;
          border-bottom: 1px solid #f0f0f0;
          padding: 16px 20px;
        }

        .kpi-body {
          padding: 20px;
        }

        .kpi-card--chart {
          min-height: 380px;
        }

        .kpi-chart-body {
          padding: 20px;
          height: calc(100% - 60px);
        }

        .kpi-chart-body--tight {
          padding: 15px 15px 5px 15px;
        }

        .kpi-chart-body--scroll {
          padding: 15px;
          overflow-y: auto;
        }

        .kpi-card-header .card-title {
          font-size: 15px;
          font-weight: 600;
          margin-bottom: 2px;
          color: #1f2937;
        }

        .portfolio-heading {
          font-size: 15px;
          font-weight: 600;
          color: #1f2937;
        }

        .provider-tile__icon {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .provider-tile__bar {
          height: 6px;
          border-radius: 3px;
          background: #f1f3f5;
          overflow: hidden;
        }

        .provider-tile__bar > div {
          height: 100%;
          border-radius: 3px;
          transition: width 0.4s ease;
        }

        /* ── Mobile ── */
        @media (max-width: 575.98px) {
          .kpi-body { padding: 14px; }
          .kpi-value { font-size: 22px; }
          .kpi-value-money { font-size: 18px; word-break: break-word; }
          .kpi-icon { width: 38px; height: 38px; }
          .kpi-card:hover { transform: none; }
          .kpi-card--chart { min-height: 0; }
          .kpi-card-header { padding: 12px 14px; }
          .kpi-chart-body { padding: 10px; height: auto; }
          .kpi-chart-body--scroll { padding: 12px; max-height: 360px; }
        }
      `}</style>
    </>
  );
};

export default AdminDashboard;
