import apiClient from './api';

export const giService = {
  // List GI & Medical entries (search, clientId)
  getGiPolicies: async (params?: any): Promise<any> => {
    try {
      const response = await apiClient.get('/gi', { params });
      return response.data;
    } catch (error: any) {
      throw error.response?.data || { error: 'Failed to get GI & Medical data' };
    }
  },

  getGiStats: async (): Promise<any> => {
    try {
      const response = await apiClient.get('/gi/stats');
      return response.data;
    } catch (error: any) {
      throw error.response?.data || { error: 'Failed to get GI & Medical stats' };
    }
  },

  getGiPolicy: async (id: string): Promise<any> => {
    try {
      const response = await apiClient.get(`/gi/${id}`);
      return response.data;
    } catch (error: any) {
      throw error.response?.data || { error: 'Failed to get GI & Medical entry' };
    }
  },

  // Excel of the rows currently shown on the page
  exportGi: async (ids: string[]): Promise<Blob> => {
    try {
      const response = await apiClient.post('/gi/export', { ids }, { responseType: 'blob' });
      return response.data;
    } catch (error: any) {
      throw error.response?.data || { error: 'Failed to export GI & Medical entries' };
    }
  },
};
