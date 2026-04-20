import { getSession } from 'next-auth/react';
import useSWR, { mutate } from 'swr';
import { useState, Fragment, useMemo, useEffect } from 'react';
import { Dialog, Transition } from '@headlessui/react';
import { PencilIcon, TrashIcon, PlusIcon, UserAddIcon, SearchIcon, XIcon, CheckIcon, ExclamationIcon } from '@heroicons/react/outline';
import orgStore from '../lib/org';
import InviteUserModal from './InviteUserModal';

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export default function UserGrantTable() {
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [selectedGrant, setSelectedGrant] = useState<any>(null);
  const [selectedProject, setSelectedProject] = useState<any>(null);
  const [editRoles, setEditRoles] = useState<string[]>([]);
  const [availableRoles, setAvailableRoles] = useState<string[]>([]);
  const [addGrantError, setAddGrantError] = useState<string>('');
  
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  
  const [editConfirmOpen, setEditConfirmOpen] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearching, setIsSearching] = useState(false);
  const [previousResultsCount, setPreviousResultsCount] = useState<number | null>(null);
  const [showSearchAnimation, setShowSearchAnimation] = useState(false);
  const [isClearingSearch, setIsClearingSearch] = useState(false);
  const [searchQueryBeforeClear, setSearchQueryBeforeClear] = useState<string>('');
  const [searchResultsChanged, setSearchResultsChanged] = useState(false);
  
  const [userSearchQuery, setUserSearchQuery] = useState<string>('');
  const [selectedUserId, setSelectedUserId] = useState<string>('');

  const org = orgStore((state) => (state as any).org);

  const addToast = (type: ToastMessage['type'], message: string) => {
    const id = Date.now().toString();
    setToasts(prev => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 5000);
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const fetcher = async (url: string) => {
    const session = (await getSession()) as any;

    return fetch(`${url}`, {
      method: 'GET',
      headers: {
        'content-Type': 'application/json',
        authorization: `Bearer ${session.accessToken}`,
      },
    })
      .then((res) => res.json())
      .then((resp) => resp ?? [])
      .catch((error) => {
        console.error(error);
      });
  };

  const { data: userGrantsResponse, error: orgError } = useSWR(
    org?.id ? `/api/usergrants?orgId=${org.id}` : null, 
    (url) => fetcher(url)
  );
  
  const usergrants = userGrantsResponse?.result || userGrantsResponse || [];
  
  const grantsArray = Array.isArray(usergrants) ? usergrants : [];
  const { data: orgUsers } = useSWR(
    org?.id ? `/api/orgusers?orgId=${org.id}` : null,
    fetcher
  );

  const fetchProjectRoles = async (projectId: string) => {
    try {
      const session = (await getSession()) as any;
      const response = await fetch(`/api/projectroles?projectId=${projectId}&orgId=${org?.id}`, {
        method: 'GET',
        headers: {
          'content-Type': 'application/json',
          authorization: `Bearer ${session.accessToken}`,
        },
      });
      if (response.ok) {
        const roles = await response.json();
        setAvailableRoles(roles);
        console.log(`Available roles for project ${projectId}:`, roles);
      } else {
        console.error('Failed to fetch project roles');
        setAvailableRoles(['admin', 'reader']);
      }
    } catch (error) {
      console.error('Error fetching project roles:', error);
      setAvailableRoles(['admin', 'reader']);
    }
  };

  const grantsByProject = grantsArray?.reduce((acc: any, grant: any) => {
    const projectId = grant.projectId;
    if (!acc[projectId]) {
      acc[projectId] = {
        projectName: grant.projectName,
        projectGrantId: grant.projectGrantId,
        users: [],
      };
    }
    acc[projectId].users.push(grant);
    return acc;
  }, {});

  const getTotalUserCount = useMemo(() => {
    if (!grantsByProject) return 0;
    return Object.values(grantsByProject).reduce((total: number, project: any) => total + project.users.length, 0);
  }, [grantsByProject]);

  const filteredGrantsByProject = useMemo(() => {
    if (!grantsByProject || !searchQuery.trim()) {
      return grantsByProject;
    }

    const query = searchQuery.toLowerCase().trim();
    const filtered: any = {};

    Object.entries(grantsByProject).forEach(([projectId, projectData]: any) => {
      const filteredUsers = projectData.users.filter((user: any) => {
        const displayName = (user.displayName || '').toLowerCase();
        const email = (user.email || '').toLowerCase();
        const username = (user.userName || '').toLowerCase();
        const firstName = (user.firstName || '').toLowerCase();
        const lastName = (user.lastName || '').toLowerCase();
        const preferredLoginName = (user.preferredLoginName || '').toLowerCase();
        
        return displayName.includes(query) || 
               email.includes(query) || 
               username.includes(query) ||
               firstName.includes(query) ||
               lastName.includes(query) ||
               preferredLoginName.includes(query);
      });

      if (filteredUsers.length > 0) {
        filtered[projectId] = {
          ...projectData,
          users: filteredUsers
        };
      }
    });

    return filtered;
  }, [grantsByProject, searchQuery]);

  const currentResultsCount = useMemo(() => {
    if (!filteredGrantsByProject) return 0;
    return Object.values(filteredGrantsByProject).reduce((total: number, project: any) => total + project.users.length, 0);
  }, [filteredGrantsByProject]);

  useEffect(() => {
    if (searchQuery.trim()) {
      setShowSearchAnimation(true);
      const timer = setTimeout(() => setShowSearchAnimation(false), 500);
      return () => clearTimeout(timer);
    }
  }, [currentResultsCount]);

  const filteredOrgUsers = useMemo(() => {
    if (!orgUsers || userSearchQuery.trim().length < 2) {
      return [];
    }

    const query = userSearchQuery.toLowerCase().trim();
    
    return orgUsers.filter((user: any) => {
      const displayName = (user.human?.profile?.displayName || '').toLowerCase();
      const email = (user.human?.email?.email || '').toLowerCase();
      const username = (user.username || '').toLowerCase();
      const firstName = (user.human?.profile?.givenName || '').toLowerCase();
      const lastName = (user.human?.profile?.familyName || '').toLowerCase();
      
      return displayName.includes(query) || 
             email.includes(query) || 
             username.includes(query) ||
             firstName.includes(query) ||
             lastName.includes(query);
    });
  }, [orgUsers, userSearchQuery]);

  const handleEditGrant = async (grant: any) => {
    setSelectedGrant(grant);
    setEditRoles(grant.roleKeys || []);
    
    await fetchProjectRoles(grant.projectId);
    
    setEditModalOpen(true);
  };

  const handleDeleteGrant = (grant: any) => {
    setSelectedGrant(grant);
    setDeleteModalOpen(true);
  };

  const handleAddGrant = async (projectId: string, projectGrantId: string, projectName: string) => {
    setSelectedProject({ id: projectId, grantId: projectGrantId, name: projectName });
    setEditRoles([]);
    setAddGrantError('');
    setUserSearchQuery('');
    setSelectedUserId('');
    
    await fetchProjectRoles(projectId);
    
    setAddModalOpen(true);
  };

  const updateUserGrant = async () => {
    if (!selectedGrant) return;
    
    setIsUpdating(true);
    
    const session = await getSession() as any;
    try {
      const response = await fetch('/api/usergrants/update', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          userId: selectedGrant.userId,
          grantId: selectedGrant.id,
          roles: editRoles,
          orgId: selectedGrant.details?.resourceOwner || selectedGrant.orgId,
        }),
      });
      
      if (response.ok) {
        mutate(`/api/usergrants?orgId=${org.id}`);
        setEditModalOpen(false);
        setEditConfirmOpen(false);
        addToast('success', `成功更新用户 ${selectedGrant.displayName} 的角色`);
      } else {
        const errorData = await response.json().catch(() => ({}));
        addToast('error', `更新角色失败: ${errorData.error || '未知错误'}`);
      }
    } catch (error) {
      console.error('Error updating user grant:', error);
      addToast('error', '更新角色失败，请稍后重试');
    } finally {
      setIsUpdating(false);
    }
  };

  const deleteUserGrant = async () => {
    if (!selectedGrant) return;
    
    setIsDeleting(true);
    
    const session = await getSession() as any;
    try {
      const response = await fetch('/api/usergrants/remove', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          userId: selectedGrant.userId,
          grantId: selectedGrant.id,
          orgId: selectedGrant.details?.resourceOwner || selectedGrant.orgId || org?.id,
        }),
      });
      
      if (response.ok) {
        mutate(`/api/usergrants?orgId=${org.id}`);
        setDeleteModalOpen(false);
        addToast('success', `已成功移除用户 ${selectedGrant.displayName} 的授权`);
      } else {
        const errorData = await response.json().catch(() => ({}));
        addToast('error', `移除授权失败: ${errorData.error || '未知错误'}`);
      }
    } catch (error) {
      console.error('Error deleting user grant:', error);
      addToast('error', '移除授权失败，请稍后重试');
    } finally {
      setIsDeleting(false);
    }
  };

  const addUserGrant = async (userId?: string) => {
    if (!selectedProject) return;
    
    const targetUserId = userId || selectedUserId;
    
    setAddGrantError('');
    
    if (!targetUserId) {
      setAddGrantError('请选择一个用户。');
      return;
    }
    
    if (editRoles.length === 0) {
      setAddGrantError('请至少选择一个角色。');
      return;
    }
    
    const existingGrant = grantsArray?.find(
      (grant: any) => grant.userId === targetUserId && grant.projectId === selectedProject.id
    );
    
    if (existingGrant) {
      setAddGrantError(`用户已拥有项目 "${selectedProject.name}" 的授权。您可以编辑现有授权。`);
      return;
    }
    
    setIsAdding(true);
    
    const session = await getSession() as any;
    try {
      const response = await fetch('/api/usergrants/add', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          userId: targetUserId,
          projectId: selectedProject.id,
          projectGrantId: selectedProject.grantId,
          roles: editRoles,
          orgId: org?.id,
        }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        setAddGrantError(`添加用户授权失败: ${errorData.error || '未知错误'}`);
        return;
      }
      
      mutate(`/api/usergrants?orgId=${org.id}`);
      setAddModalOpen(false);
      setAddGrantError('');
      setEditRoles([]);
      setUserSearchQuery('');
      setSelectedUserId('');
      addToast('success', `成功为用户添加项目 "${selectedProject.name}" 的授权`);
    } catch (error) {
      console.error('Error adding user grant:', error);
      setAddGrantError('添加用户授权失败，请稍后重试。');
    } finally {
      setIsAdding(false);
    }
  };

  const handleUserCreated = (userData: any) => {
    mutate(`/api/usergrants?orgId=${org.id}`);
    mutate(`/api/orgusers?orgId=${org.id}`);
    console.log('User created successfully:', userData);
  };

  const handleEditConfirm = () => {
    if (selectedGrant) {
      const hasNoChanges = 
        JSON.stringify(selectedGrant.roleKeys || []) === JSON.stringify(editRoles);
      
      if (hasNoChanges) {
        addToast('info', '角色未发生变化，无需更新');
        setEditModalOpen(false);
        return;
      }
    }
    
    setEditConfirmOpen(true);
  };

  const getRoleChangesSummary = () => {
    if (!selectedGrant) return null;
    
    const originalRoles = selectedGrant.roleKeys || [];
    const newRoles = editRoles;
    
    const addedRoles = newRoles.filter(r => !originalRoles.includes(r));
    const removedRoles = originalRoles.filter(r => !newRoles.includes(r));
    
    return { addedRoles, removedRoles };
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 relative">
      <div className="fixed top-4 right-4 z-50 space-y-2 max-w-sm w-full">
        {toasts.map((toast) => (
          <Transition
            key={toast.id}
            show={true}
            enter="transition-opacity duration-300"
            enterFrom="opacity-0 transform translate-x-4"
            enterTo="opacity-100 transform translate-x-0"
            leave="transition-opacity duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className={`rounded-lg p-4 shadow-lg border backdrop-blur-sm ${
              toast.type === 'success' 
                ? 'bg-green-900/90 border-green-700 text-green-100' 
                : toast.type === 'error'
                  ? 'bg-red-900/90 border-red-700 text-red-100'
                  : 'bg-blue-900/90 border-blue-700 text-blue-100'
            }`}>
              <div className="flex items-start">
                <div className="flex-shrink-0">
                  {toast.type === 'success' ? (
                    <CheckIcon className="h-5 w-5 text-green-400" />
                  ) : toast.type === 'error' ? (
                    <ExclamationIcon className="h-5 w-5 text-red-400" />
                  ) : (
                    <svg className="h-5 w-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  )}
                </div>
                <div className="ml-3 w-0 flex-1">
                  <p className="text-sm font-medium">
                    {toast.type === 'success' ? '成功' : toast.type === 'error' ? '错误' : '提示'}
                  </p>
                  <p className="mt-1 text-sm opacity-90 break-words">
                    {toast.message}
                  </p>
                </div>
                <button
                  onClick={() => removeToast(toast.id)}
                  className="ml-4 flex-shrink-0 opacity-70 hover:opacity-100 transition-opacity"
                >
                  <XIcon className="h-5 w-5" />
                </button>
              </div>
            </div>
          </Transition>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-4">
        <div className="flex-1 min-w-0">
          <h2 className="text-xl sm:text-2xl mt-4 font-semibold">用户授权管理</h2>
          <p className="text-sm text-gray-300 mt-2">管理组织中所有已授权项目的用户权限。</p>
        </div>
        <div className="flex-shrink-0">
          <button
            onClick={() => setInviteModalOpen(true)}
            className="flex items-center justify-center w-full sm:w-auto px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 transition-colors text-sm font-medium shadow-sm hover:shadow-md"
          >
            <UserAddIcon className="w-4 h-4 mr-2 flex-shrink-0" />
            <span className="whitespace-nowrap">邀请用户</span>
          </button>
        </div>
      </div>

      <div className="mb-6">
        <div className="relative max-w-md">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <SearchIcon className={`h-5 w-5 transition-colors duration-200 ${
              searchQuery.trim() ? 'text-blue-500' : 'text-gray-400'
            }`} />
          </div>
          <input
            type="text"
            placeholder="按姓名、邮箱或用户名搜索用户..."
            value={searchQuery}
            onChange={(e) => {
              if (searchQuery.trim()) {
                setPreviousResultsCount(currentResultsCount);
              }
              setSearchQuery(e.target.value);
            }}
            onInput={() => {
              if (searchQuery.trim()) {
                setSearchResultsChanged(true);
                setTimeout(() => setSearchResultsChanged(false), 300);
              }
            }}
            className={`w-full pl-10 pr-12 py-3 border-2 rounded-lg shadow-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:ring-4 focus:ring-blue-200 dark:focus:ring-blue-800 focus:border-blue-500 text-sm transition-all duration-200 ${
              showSearchAnimation ? 'scale-[1.01] shadow-md' : 'scale-100'
            } ${
              searchQuery.trim() 
                ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-900/20' 
                : 'border-gray-300 dark:border-gray-600'
            }`}
          />
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQueryBeforeClear(searchQuery);
                setPreviousResultsCount(currentResultsCount);
                setIsClearingSearch(true);
                setSearchQuery('');
                setTimeout(() => setIsClearingSearch(false), 500);
              }}
              className="absolute inset-y-0 right-0 pr-2 flex items-center justify-center w-10 h-10 rounded-full hover:bg-gray-100 dark:hover:bg-gray-600 transition-all duration-200 group"
            >
              <XIcon className="h-5 w-5 text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-200 transition-colors" />
            </button>
          )}
        </div>
        
        {(searchQuery.trim() || isClearingSearch) && (
          <div className="mt-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-sm">
              <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full transition-all duration-300 shadow-sm ${
                currentResultsCount > 0 
                  ? 'bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-800' 
                  : 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
              } ${
                showSearchAnimation ? 'scale-[1.02] shadow-md' : 'scale-100'
              }`}>
                {currentResultsCount > 0 ? (
                  <div className="flex-shrink-0 w-5 h-5 rounded-full bg-green-500 dark:bg-green-400 flex items-center justify-center">
                    <CheckIcon className="h-3 w-3 text-white" />
                  </div>
                ) : (
                  <div className="flex-shrink-0 w-5 h-5 rounded-full bg-amber-500 dark:bg-amber-400 flex items-center justify-center">
                    <SearchIcon className="h-3 w-3 text-white" />
                  </div>
                )}
                <div className="flex flex-col">
                  <span className="font-bold text-sm">
                    {currentResultsCount > 0
                      ? `${currentResultsCount} 个结果`
                      : `无匹配结果`
                    }
                  </span>
                  <span className="text-xs opacity-80">
                    {currentResultsCount > 0
                      ? `匹配"${searchQuery || searchQueryBeforeClear}"`
                      : `搜索"${searchQuery || searchQueryBeforeClear}"`
                    }
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-gray-800 rounded-md">
                  <svg className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                  <span className="text-sm text-gray-600 dark:text-gray-300">
                    全部 {getTotalUserCount} 个用户
                  </span>
                </div>
                {currentResultsCount !== getTotalUserCount && (
                  <button
                    onClick={() => {
                      if (searchQuery.trim()) {
                        setSearchQueryBeforeClear(searchQuery);
                        setPreviousResultsCount(currentResultsCount);
                        setIsClearingSearch(true);
                      }
                      setSearchQuery('');
                      setTimeout(() => setIsClearingSearch(false), 500);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 rounded-md hover:bg-blue-200 dark:hover:bg-blue-800 transition-all duration-200 font-medium text-sm"
                  >
                    <XIcon className="h-4 w-4" />
                    显示全部
                  </button>
                )}
              </div>
            </div>
            
            {searchResultsChanged && searchQuery.trim() && (
              <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-full text-xs font-medium">
                <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
                </svg>
                结果已更新
              </div>
            )}
            
            {previousResultsCount !== null && currentResultsCount !== previousResultsCount && searchQuery.trim() && (
              <div className="mt-2 flex items-center gap-2">
                {currentResultsCount > previousResultsCount ? (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400 rounded-full text-xs">
                    <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                    </svg>
                    新增 {currentResultsCount - previousResultsCount} 个结果
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 rounded-full text-xs">
                    <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                    </svg>
                    减少 {previousResultsCount - currentResultsCount} 个结果
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        
        {isClearingSearch && (
          <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 bg-gray-100 dark:bg-gray-800 rounded-md text-sm text-gray-600 dark:text-gray-300">
            <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            正在恢复全部列表...
          </div>
        )}
      </div>

      {filteredGrantsByProject &&
        Object.entries(filteredGrantsByProject).map(([projectId, projectData]: any) => (
          <div 
            key={projectId} 
            className={`mb-8 transition-all duration-300 ${
              showSearchAnimation && searchQuery.trim() ? 'opacity-90' : 'opacity-100'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 sm:gap-4 mb-4">
              <h3 className="text-lg sm:text-xl font-semibold truncate flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                {projectData.projectName}
              </h3>
              <button
                onClick={() => handleAddGrant(projectId, projectData.projectGrantId, projectData.projectName)}
                className="flex items-center justify-center sm:justify-start px-3 py-2 sm:py-1.5 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm font-medium transition-colors shadow-sm hover:shadow-md"
              >
                <PlusIcon className="w-4 h-4 mr-1 flex-shrink-0" />
                <span className="whitespace-nowrap">添加用户授权</span>
              </button>
            </div>
            <div className="-mx-4 sm:-mx-8 px-4 sm:px-8 py-4 overflow-x-auto">
              <div className="inline-block min-w-full shadow-md rounded-lg overflow-hidden">
                <table className="min-w-full leading-normal">
                  <thead>
                    <tr>
                      <th className="px-3 sm:px-5 py-3 border-b-2 border-white/20 text-left text-xs text-gray-200 uppercase tracking-wider">
                        用户
                      </th>
                      <th className="hidden sm:table-cell px-3 sm:px-5 py-3 border-b-2 border-white/20 text-left text-xs text-gray-200 uppercase tracking-wider">
                        角色
                      </th>
                      <th className="px-3 sm:px-5 py-3 border-b-2 border-white/20 text-left text-xs text-gray-200 uppercase tracking-wider">
                        操作
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {projectData.users.map((user: any, i: number) => (
                      <tr 
                        key={`${user.id}${i}`} 
                        className={`group hover:bg-gray-700/50 transition-colors ${
                          searchQuery.trim() && (
                            (user.displayName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                            (user.email || '').toLowerCase().includes(searchQuery.toLowerCase())
                          ) ? 'bg-blue-900/20' : ''
                        }`}
                      >
                        <td className="px-3 sm:px-5 py-3 sm:py-4 border-b border-gray-600 text-sm group">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                            <div className="flex-shrink-0 w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-medium text-sm">
                              {(user.displayName || user.email || '?').charAt(0).toUpperCase()}
                            </div>
                            <div className="flex flex-col">
                              <p className="text-white text-sm sm:text-base font-medium">{user.displayName}</p>
                              <p className="text-xs sm:text-sm text-gray-400">{user.email}</p>
                              <p className="sm:hidden text-xs text-gray-300 mt-1">
                                {user.roleKeys && user.roleKeys.length > 0 
                                  ? user.roleKeys.map((r: string) => (
                                      <span key={r} className="inline-block mr-1 mb-1 px-2 py-0.5 bg-gray-700 rounded text-xs">
                                        {r}
                                      </span>
                                    ))
                                  : <span className="text-gray-400 italic">未分配角色</span>
                                }
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="hidden sm:table-cell px-3 sm:px-5 py-5 border-b border-gray-600 text-sm group">
                          <div className="flex flex-wrap gap-1">
                            {user.roleKeys && user.roleKeys.length > 0 
                              ? user.roleKeys.map((role: string) => (
                                  <span 
                                    key={role} 
                                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200"
                                  >
                                    {role}
                                  </span>
                                ))
                              : <span className="text-gray-400 italic">未分配角色</span>
                            }
                          </div>
                        </td>
                        <td className="px-3 sm:px-5 py-3 sm:py-5 border-b border-gray-600 text-sm group">
                          <div className="flex flex-col sm:flex-row gap-2 sm:gap-1 sm:space-x-2">
                            <button
                              onClick={() => handleEditGrant(user)}
                              className="flex items-center justify-center gap-1.5 px-3 sm:px-2 py-2.5 sm:py-1.5 text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/40 hover:bg-blue-200 dark:hover:bg-blue-800 rounded-lg sm:rounded-md transition-all group-hover:shadow-sm shadow-sm sm:shadow-none"
                              title={user.roleKeys && user.roleKeys.length > 0 ? "编辑角色" : "添加角色"}
                            >
                              <PencilIcon className="w-4 h-4 flex-shrink-0" />
                              <span className="sm:hidden text-xs font-medium">编辑</span>
                            </button>
                            <button
                              onClick={() => handleDeleteGrant(user)}
                              className="flex items-center justify-center gap-1.5 px-3 sm:px-2 py-2.5 sm:py-1.5 text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/40 hover:bg-red-200 dark:hover:bg-red-800 rounded-lg sm:rounded-md transition-all group-hover:shadow-sm shadow-sm sm:shadow-none"
                              title="移除授权"
                            >
                              <TrashIcon className="w-4 h-4 flex-shrink-0" />
                              <span className="sm:hidden text-xs font-medium">移除</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ))}

      {(!filteredGrantsByProject || Object.keys(filteredGrantsByProject).length === 0) && (
        <div className="w-full flex flex-col items-center justify-center py-12 px-6 bg-black/5 dark:bg-white/5 rounded-lg">
          <div className="text-center">
            {searchQuery.trim() ? (
              <>
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-yellow-100 dark:bg-yellow-900/30 flex items-center justify-center">
                  <SearchIcon className="h-8 w-8 text-yellow-500" />
                </div>
                <p className="text-lg font-medium text-gray-700 dark:text-gray-300 mb-2">
                  未找到匹配的用户
                </p>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  未找到匹配 "{searchQuery}" 的用户。请尝试其他搜索词。
                </p>
                <button
                  onClick={() => setSearchQuery('')}
                  className="mt-4 inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-blue-700 bg-blue-100 hover:bg-blue-200 dark:text-blue-200 dark:bg-blue-900/50 dark:hover:bg-blue-900/70 transition-colors"
                >
                  <XIcon className="w-4 h-4 mr-2" />
                  清除搜索
                </button>
              </>
            ) : (
              <>
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
                  <svg className="h-8 w-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                  </svg>
                </div>
                <p className="text-lg font-medium text-gray-700 dark:text-gray-300 mb-2">
                  暂无用户授权
                </p>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  尚未找到用户授权。需要先为用户分配项目访问权限。
                </p>
                <button
                  onClick={() => setInviteModalOpen(true)}
                  className="mt-4 inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-green-600 hover:bg-green-700 shadow-sm transition-colors"
                >
                  <UserAddIcon className="w-4 h-4 mr-2" />
                  邀请第一个用户
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <Transition appear show={editModalOpen} as={Fragment}>
        <Dialog as="div" className="relative z-10" onClose={() => !isUpdating && setEditModalOpen(false)}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-black bg-opacity-50" />
          </Transition.Child>

          <div className="fixed inset-0 overflow-y-auto">
            <div className="flex min-h-full items-center justify-center p-2 sm:p-4 text-center">
              <Transition.Child
                as={Fragment}
                enter="ease-out duration-300"
                enterFrom="opacity-0 scale-95"
                enterTo="opacity-100 scale-100"
                leave="ease-in duration-200"
                leaveFrom="opacity-100 scale-100"
                leaveTo="opacity-0 scale-95"
              >
                <Dialog.Panel className="w-full max-w-md transform overflow-hidden rounded-2xl bg-zitadelblue-700 border border-zitadelblue-600 p-3 sm:p-6 text-left align-middle shadow-xl transition-all">
                  <Dialog.Title as="h3" className="text-base sm:text-lg font-medium leading-6 text-white flex items-center gap-2">
                    <PencilIcon className="w-5 h-5 text-blue-400" />
                    {selectedGrant?.roleKeys && selectedGrant.roleKeys.length > 0 ? '编辑用户角色' : '添加用户角色'}
                  </Dialog.Title>
                  <div className="mt-2">
                    <p className="text-xs sm:text-sm text-gray-300">
                      <span className="font-medium text-white">{selectedGrant?.displayName}</span> - {selectedGrant?.projectName}
                    </p>
                  </div>

                  <div className="mt-4">
                    <label className="block text-sm font-medium text-gray-200 mb-2">
                      选择角色:
                    </label>
                    <div className="space-y-2">
                      {availableRoles.map((role) => (
                        <label 
                          key={role} 
                          className={`flex items-center p-2 sm:p-3 rounded-md border cursor-pointer transition-all ${
                            editRoles.includes(role)
                              ? 'bg-zitadelaccent-500/20 border-zitadelaccent-500'
                              : 'bg-zitadelblue-800 border-zitadelblue-600 hover:border-zitadelblue-500 hover:bg-zitadelblue-750'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={editRoles.includes(role)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setEditRoles([...editRoles, role]);
                              } else {
                                setEditRoles(editRoles.filter((r) => r !== role));
                              }
                            }}
                            className="mr-2 sm:mr-3 rounded border-zitadelblue-600 bg-zitadelblue-800 text-zitadelaccent-500 focus:ring-zitadelaccent-500"
                          />
                          <span className="text-white text-sm sm:text-base">{role}</span>
                        </label>
                      ))}
                    </div>
                    {availableRoles.length === 0 && (
                      <p className="text-sm text-gray-400 italic">该项目暂无可用角色</p>
                    )}
                  </div>

                  <div className="mt-4 sm:mt-6 pt-3 sm:pt-4 border-t border-zitadelblue-600">
                    <div className="flex flex-col sm:flex-row sm:justify-end gap-2 sm:gap-3">
                      <button
                        type="button"
                        className="order-2 sm:order-1 inline-flex justify-center items-center rounded-md border border-zitadelblue-500 bg-zitadelblue-600 px-4 py-2.5 sm:py-2 text-sm font-medium text-gray-200 hover:bg-zitadelblue-500 focus:outline-none focus:ring-2 focus:ring-zitadelaccent-500 focus:ring-offset-2 focus:ring-offset-zitadelblue-700 w-full sm:w-auto transition-colors"
                        onClick={() => !isUpdating && setEditModalOpen(false)}
                        disabled={isUpdating}
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        className="order-1 sm:order-2 inline-flex justify-center items-center rounded-md border border-transparent bg-blue-600 px-4 py-2.5 sm:py-2 text-sm font-medium text-white hover:bg-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-zitadelblue-700 disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto transition-all shadow-sm"
                        onClick={handleEditConfirm}
                        disabled={isUpdating || editRoles.length === 0}
                      >
                        {isUpdating ? (
                          <>
                            <svg className="animate-spin -ml-1 mr-2 h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            保存中...
                          </>
                        ) : (
                          <>
                            <CheckIcon className="w-4 h-4 mr-2" />
                            保存更改
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition>

      <Transition appear show={editConfirmOpen} as={Fragment}>
        <Dialog as="div" className="relative z-20" onClose={() => !isUpdating && setEditConfirmOpen(false)}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-black bg-opacity-70" />
          </Transition.Child>

          <div className="fixed inset-0 overflow-y-auto">
            <div className="flex min-h-full items-center justify-center p-2 sm:p-4 text-center">
              <Transition.Child
                as={Fragment}
                enter="ease-out duration-300"
                enterFrom="opacity-0 scale-95"
                enterTo="opacity-100 scale-100"
                leave="ease-in duration-200"
                leaveFrom="opacity-100 scale-100"
                leaveTo="opacity-0 scale-95"
              >
                <Dialog.Panel className="w-full max-w-sm transform overflow-hidden rounded-2xl bg-zitadelblue-700 border border-blue-500 p-4 sm:p-6 text-left align-middle shadow-xl transition-all">
                  <div className="flex items-start">
                    <div className="flex-shrink-0 w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                      <PencilIcon className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div className="ml-3">
                      <Dialog.Title as="h3" className="text-base sm:text-lg font-medium leading-6 text-white">
                        确认修改角色
                      </Dialog.Title>
                      <div className="mt-2">
                        <p className="text-sm text-gray-300">
                          确定要修改 <span className="font-medium text-white">{selectedGrant?.displayName}</span> 的角色吗？
                        </p>
                        
                        {getRoleChangesSummary() && (
                          <div className="mt-3 p-3 bg-zitadelblue-800 rounded-md">
                            {getRoleChangesSummary()?.addedRoles.length > 0 && (
                              <div className="mb-2">
                                <p className="text-xs text-green-400 font-medium mb-1">+ 新增角色:</p>
                                <div className="flex flex-wrap gap-1">
                                  {getRoleChangesSummary()?.addedRoles.map(role => (
                                    <span key={role} className="inline-block px-2 py-0.5 bg-green-900/50 text-green-300 rounded text-xs">
                                      {role}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                            {getRoleChangesSummary()?.removedRoles.length > 0 && (
                              <div>
                                <p className="text-xs text-red-400 font-medium mb-1">- 移除角色:</p>
                                <div className="flex flex-wrap gap-1">
                                  {getRoleChangesSummary()?.removedRoles.map(role => (
                                    <span key={role} className="inline-block px-2 py-0.5 bg-red-900/50 text-red-300 rounded text-xs line-through">
                                      {role}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 sm:mt-6 pt-3 sm:pt-4 border-t border-zitadelblue-600">
                    <div className="flex flex-col sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
                      <button
                        type="button"
                        className="order-2 sm:order-1 inline-flex justify-center items-center rounded-lg border-2 border-gray-300 dark:border-zitadelblue-500 bg-white dark:bg-zitadelblue-600 px-4 py-2.5 sm:py-2 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-zitadelblue-500 focus:outline-none focus:ring-2 focus:ring-gray-300 dark:focus:ring-zitadelaccent-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-zitadelblue-700 w-full sm:w-auto transition-all shadow-sm"
                        onClick={() => !isUpdating && setEditConfirmOpen(false)}
                        disabled={isUpdating}
                      >
                        <span>返回编辑</span>
                      </button>
                      <button
                        type="button"
                        className="order-1 sm:order-2 inline-flex justify-center items-center rounded-lg border-2 border-blue-600 bg-blue-600 px-5 py-2.5 sm:py-2 text-sm font-bold text-white hover:bg-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-zitadelblue-700 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-blue-600 w-full sm:w-auto transition-all shadow-md shadow-blue-500/30"
                        onClick={updateUserGrant}
                        disabled={isUpdating}
                      >
                        {isUpdating ? (
                          <>
                            <svg className="animate-spin -ml-1 mr-2 h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span className="font-bold">正在更新...</span>
                          </>
                        ) : (
                          <>
                            <CheckIcon className="w-5 h-5 mr-2" />
                            <span className="font-bold">确认修改</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition>

      <Transition appear show={deleteModalOpen} as={Fragment}>
        <Dialog as="div" className="relative z-10" onClose={() => !isDeleting && setDeleteModalOpen(false)}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-black bg-opacity-50" />
          </Transition.Child>

          <div className="fixed inset-0 overflow-y-auto">
            <div className="flex min-h-full items-center justify-center p-2 sm:p-4 text-center">
              <Transition.Child
                as={Fragment}
                enter="ease-out duration-300"
                enterFrom="opacity-0 scale-95"
                enterTo="opacity-100 scale-100"
                leave="ease-in duration-200"
                leaveFrom="opacity-100 scale-100"
                leaveTo="opacity-0 scale-95"
              >
                <Dialog.Panel className="w-full max-w-md transform overflow-hidden rounded-2xl bg-zitadelblue-700 border border-red-500 p-4 sm:p-6 text-left align-middle shadow-xl transition-all">
                  <div className="flex items-start">
                    <div className="flex-shrink-0 w-12 h-12 rounded-full bg-red-100 dark:bg-red-900 flex items-center justify-center">
                      <TrashIcon className="h-6 w-6 text-red-600 dark:text-red-400" />
                    </div>
                    <div className="ml-4">
                      <Dialog.Title as="h3" className="text-base sm:text-lg font-medium leading-6 text-white">
                        确认移除用户授权
                      </Dialog.Title>
                      <div className="mt-2">
                        <p className="text-sm text-gray-300">
                          确定要移除 <span className="font-medium text-white">{selectedGrant?.displayName}</span> 对 
                          <span className="font-medium text-white"> {selectedGrant?.projectName}</span> 的访问权限吗？
                        </p>
                        <p className="mt-2 text-xs text-red-400">
                          <ExclamationIcon className="h-4 w-4 inline mr-1" />
                          此操作不可撤销。用户将失去该项目的所有访问权限。
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 sm:mt-6 pt-3 sm:pt-4 border-t border-zitadelblue-600">
                    <div className="flex flex-col sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
                      <button
                        type="button"
                        className="order-2 sm:order-1 inline-flex justify-center items-center rounded-lg border-2 border-gray-300 dark:border-zitadelblue-500 bg-white dark:bg-zitadelblue-600 px-4 py-2.5 sm:py-2 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-zitadelblue-500 w-full sm:w-auto transition-all shadow-sm"
                        onClick={() => !isDeleting && setDeleteModalOpen(false)}
                        disabled={isDeleting}
                      >
                        <span>取消</span>
                      </button>
                      <button
                        type="button"
                        className="order-1 sm:order-2 inline-flex justify-center items-center rounded-lg border-2 border-red-600 bg-red-600 px-5 py-2.5 sm:py-2 text-sm font-bold text-white hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-red-600 w-full sm:w-auto transition-all shadow-md shadow-red-500/30"
                        onClick={deleteUserGrant}
                        disabled={isDeleting}
                      >
                        {isDeleting ? (
                          <>
                            <svg className="animate-spin -ml-1 mr-2 h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span className="font-bold">正在移除...</span>
                          </>
                        ) : (
                          <>
                            <TrashIcon className="w-5 h-5 mr-2" />
                            <span className="font-bold">确认移除</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition>

      <Transition appear show={addModalOpen} as={Fragment}>
        <Dialog as="div" className="relative z-10" onClose={() => !isAdding && {
          setAddModalOpen(false);
          setAddGrantError('');
        }}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-black bg-opacity-50" />
          </Transition.Child>

          <div className="fixed inset-0 overflow-y-auto">
            <div className="flex min-h-full items-center justify-center p-2 sm:p-4 text-center">
              <Transition.Child
                as={Fragment}
                enter="ease-out duration-300"
                enterFrom="opacity-0 scale-95"
                enterTo="opacity-100 scale-100"
                leave="ease-in duration-200"
                leaveFrom="opacity-100 scale-100"
                leaveTo="opacity-0 scale-95"
              >
                <Dialog.Panel className="w-full max-w-md transform overflow-hidden rounded-2xl bg-zitadelblue-700 border border-zitadelblue-600 p-3 sm:p-6 text-left align-middle shadow-xl transition-all max-h-screen overflow-y-auto">
                  <Dialog.Title as="h3" className="text-base sm:text-lg font-medium leading-6 text-white flex items-center gap-2">
                    <PlusIcon className="w-5 h-5 text-blue-400" />
                    添加用户授权
                  </Dialog.Title>
                  <div className="mt-2">
                    <p className="text-xs sm:text-sm text-gray-300">
                      为用户添加对 <span className="font-medium text-white">{selectedProject?.name}</span> 的访问权限
                    </p>
                  </div>

                  {addGrantError && (
                    <div className="mt-3 p-3 rounded-md bg-red-900/30 border border-red-700">
                      <div className="flex">
                        <div className="flex-shrink-0">
                          <ExclamationIcon className="h-5 w-5 text-red-400" />
                        </div>
                        <div className="ml-3">
                          <p className="text-sm text-red-200 break-words">
                            {addGrantError}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="mt-4">
                    <label className="block text-sm font-medium text-gray-200 mb-2">
                      搜索用户:
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <SearchIcon className="h-5 w-5 text-gray-400" />
                      </div>
                      <input
                        type="text"
                        placeholder="按姓名、邮箱或用户名搜索..."
                        value={userSearchQuery}
                        onChange={(e) => {
                          setUserSearchQuery(e.target.value);
                          setSelectedUserId('');
                          if (addGrantError) {
                            setAddGrantError('');
                          }
                        }}
                        className="w-full pl-10 pr-4 py-2 border border-zitadelblue-600 rounded-md shadow-sm bg-zitadelblue-800 text-white placeholder-gray-400 focus:ring-2 focus:ring-zitadelaccent-500 focus:border-zitadelaccent-500 text-sm"
                      />
                    </div>
                    
                    {userSearchQuery.trim().length >= 2 && (
                      <div className="mt-2 max-h-48 overflow-y-auto border border-zitadelblue-600 rounded-md bg-zitadelblue-800">
                        {filteredOrgUsers.length > 0 ? (
                          <div className="py-1">
                            {filteredOrgUsers.map((user: any) => (
                              <button
                                key={user.userId}
                                type="button"
                                onClick={() => {
                                  setSelectedUserId(user.userId);
                                  setUserSearchQuery(user.human?.profile?.displayName || user.username || '未知用户');
                                  if (addGrantError) {
                                    setAddGrantError('');
                                  }
                                }}
                                className={`w-full text-left px-3 py-2.5 hover:bg-zitadelblue-600 transition-colors ${
                                  selectedUserId === user.userId 
                                    ? 'bg-zitadelaccent-500/20 text-zitadelaccent-200' 
                                    : 'text-white'
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white text-xs font-medium">
                                    {(user.human?.profile?.displayName || user.username || '?').charAt(0).toUpperCase()}
                                  </div>
                                  <div className="flex flex-col min-w-0">
                                    <span className="font-medium text-sm truncate">
                                      {user.human?.profile?.displayName || user.username || '未知用户'}
                                    </span>
                                    <span className="text-xs text-gray-400 truncate">
                                      {user.human?.email?.email || '无邮箱'} • {user.username || '无用户名'}
                                    </span>
                                  </div>
                                  {selectedUserId === user.userId && (
                                    <CheckIcon className="w-4 h-4 text-green-400 flex-shrink-0" />
                                  )}
                                </div>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="py-3 px-3 text-center">
                            <ExclamationIcon className="h-8 w-8 mx-auto text-gray-500 mb-2" />
                            <p className="text-sm text-gray-400">
                              未找到匹配 "{userSearchQuery}" 的用户
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                              请尝试其他搜索词或先邀请新用户
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                    
                    {selectedUserId && userSearchQuery.trim() && (
                      <div className="mt-2 p-2.5 bg-green-900/30 border border-green-700 rounded-md">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <CheckIcon className="h-4 w-4 text-green-400" />
                            <span className="text-sm text-green-200 font-medium">
                              已选择: {userSearchQuery}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUserId('');
                              setUserSearchQuery('');
                            }}
                            className="text-green-300 hover:text-green-100 ml-2 transition-colors"
                          >
                            <XIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}
                    
                    {userSearchQuery.trim().length > 0 && userSearchQuery.trim().length < 2 && (
                      <p className="mt-1 text-xs text-gray-400 flex items-center">
                        <svg className="h-3 w-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        请至少输入 2 个字符以搜索用户
                      </p>
                    )}
                  </div>

                  <div className="mt-4">
                    <label className="block text-sm font-medium text-gray-200 mb-2">
                      选择角色:
                    </label>
                    <div className="space-y-2">
                      {availableRoles.map((role) => (
                        <label 
                          key={role} 
                          className={`flex items-center p-2 sm:p-3 rounded-md border cursor-pointer transition-all ${
                            editRoles.includes(role)
                              ? 'bg-zitadelaccent-500/20 border-zitadelaccent-500'
                              : 'bg-zitadelblue-800 border-zitadelblue-600 hover:border-zitadelblue-500 hover:bg-zitadelblue-750'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={editRoles.includes(role)}
                            onChange={(e) => {
                              if (addGrantError) {
                                setAddGrantError('');
                              }
                              
                              if (e.target.checked) {
                                setEditRoles([...editRoles, role]);
                              } else {
                                setEditRoles(editRoles.filter((r) => r !== role));
                              }
                            }}
                            className="mr-2 sm:mr-3 rounded border-zitadelblue-600 bg-zitadelblue-800 text-zitadelaccent-500 focus:ring-zitadelaccent-500"
                          />
                          <span className="text-white text-sm sm:text-base">{role}</span>
                        </label>
                      ))}
                    </div>
                    {availableRoles.length === 0 && (
                      <p className="text-sm text-gray-400 italic">该项目暂无可用角色</p>
                    )}
                  </div>

                  <div className="mt-4 sm:mt-6 pt-3 sm:pt-4 border-t border-zitadelblue-600">
                    <div className="flex flex-col sm:flex-row sm:justify-end gap-2 sm:gap-3">
                      <button
                        type="button"
                        className="order-2 sm:order-1 inline-flex justify-center items-center rounded-md border border-zitadelblue-500 bg-zitadelblue-600 px-4 py-2.5 sm:py-2 text-sm font-medium text-gray-200 hover:bg-zitadelblue-500 w-full sm:w-auto transition-colors"
                        onClick={() => !isAdding && {
                          setAddModalOpen(false);
                          setAddGrantError('');
                        }}
                        disabled={isAdding}
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        className="order-1 sm:order-2 inline-flex justify-center items-center rounded-md border border-transparent bg-blue-600 px-4 py-2.5 sm:py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto transition-all shadow-sm"
                        onClick={() => {
                          if (selectedUserId) {
                            addUserGrant(selectedUserId);
                          } else {
                            setAddGrantError('请从搜索结果中选择一个用户。');
                          }
                        }}
                        disabled={isAdding || editRoles.length === 0}
                      >
                        {isAdding ? (
                          <>
                            <svg className="animate-spin -ml-1 mr-2 h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            添加中...
                          </>
                        ) : (
                          <>
                            <PlusIcon className="w-4 h-4 mr-2" />
                            添加授权
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition>

      <InviteUserModal
        isOpen={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        onUserCreated={handleUserCreated}
      />
    </div>
  );
}
