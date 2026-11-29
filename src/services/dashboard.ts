import apiClient from './api';

export const dashboardService = {
  getPerformance: async (): Promise<any> => {
    try {
      const response = await apiClient.get('/dashboard/performance');
      return response.data;
    } catch (error: any) {
      throw error.response?.data || { error: 'Failed to get performance' };
    }
  },

  // How CRM clients spread across ABSA, Old Mutual, MMF and GI & Medical
  getProviderReach: async (): Promise<any> => {
    try {
      const response = await apiClient.get('/dashboard/provider-reach');
      return response.data;
    } catch (error: any) {
      throw error.response?.data || { error: 'Failed to get provider reach' };
    }
  },
};