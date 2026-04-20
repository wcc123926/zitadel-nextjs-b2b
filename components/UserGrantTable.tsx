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

      <div className="mb-8">
        <div className="relative max-w-lg">
          <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none">
            <SearchIcon className="h-6 w-6 text-gray-400" />
          </div>
          <input
            type="text"
            placeholder="输入姓名、邮箱或用户名搜索..."
            value={searchQuery}
            onChange={(e) => {
              if (searchQuery.trim()) {
                setPreviousResultsCount(currentResultsCount);
              }
              setSearchQuery(e.target.value);
            }}
            className={`w-full pl-14 pr-14 py-3.5 border-2 rounded-2xl shadow-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:ring-4 focus:ring-blue-200 focus:border-blue-500 text-lg transition-all duration-300 ${
              searchQuery.trim() 
                ? 'border-blue-500 ring-4 ring-blue-100 shadow-lg' 
                : 'border-gray-200 hover:border-gray-300 hover:shadow-md'
            }`}
          />
          {searchQuery && (
            <button
              onClick={() => {
                setPreviousResultsCount(currentResultsCount);
                setSearchQuery('');
              }}
              className="absolute inset-y-0 right-0 pr-3 flex items-center p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-600 transition-all duration-200"
              title="清除搜索"
            >
              <div className="w-7 h-7 rounded-full bg-gray-200 dark:bg-gray-600 flex items-center justify-center">
                <XIcon className="h-4 w-4 text-gray-600 dark:text-gray-300" />
              </div>
            </button>
          )}
        </div>
        
        <div className="mt-5">
          {searchQuery.trim() ? (
            currentResultsCount > 0 ? (
              <div className="bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/30 dark:to-emerald-900/30 border-l-4 border-green-500 rounded-xl p-5 shadow-md transition-all duration-300">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-green-100 to-emerald-100 dark:from-green-800/50 dark:to-emerald-800/50 flex items-center justify-center flex-shrink-0 shadow-sm">
                      <CheckIcon className="h-7 w-7 text-green-600 dark:text-green-300" />
                    </div>
                    <div>
                      <p className="text-green-800 dark:text-green-100 font-bold text-xl mb-1">
                        搜索成功
                      </p>
                      <p className="text-green-700 dark:text-green-200 text-base">
                        找到 <span className="text-2xl font-black text-green-600 dark:text-green-400">{currentResultsCount}</span> 个匹配 "<span className="font-semibold text-green-800 dark:text-green-100">{searchQuery}</span>" 的用户
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setPreviousResultsCount(currentResultsCount);
                      setSearchQuery('');
                    }}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-xl shadow-lg hover:from-green-500 hover:to-emerald-500 hover:shadow-xl transition-all duration-200 text-base font-semibold active:scale-[0.98]"
                  >
                    <XIcon className="h-5 w-5" />
                    清除搜索
                  </button>
                </div>
                {previousResultsCount !== null && currentResultsCount !== previousResultsCount && (
                  <div className="mt-4 pt-4 border-t border-green-200/60 dark:border-green-800/40">
                    <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg ${
                      currentResultsCount > previousResultsCount
                        ? 'bg-green-100/80 dark:bg-green-800/30 text-green-700 dark:text-green-200'
                        : 'bg-amber-100/80 dark:bg-amber-800/30 text-amber-700 dark:text-amber-200'
                    }`}>
                      {currentResultsCount > previousResultsCount ? (
                        <>
                          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                          </svg>
                          <span className="text-base font-medium">
                            新增 <span className="font-black text-lg">{currentResultsCount - previousResultsCount}</span> 个结果
                          </span>
                        </>
                      ) : (
                        <>
                          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                          </svg>
                          <span className="text-base font-medium">
                            减少 <span className="font-black text-lg">{previousResultsCount - currentResultsCount}</span> 个结果
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-900/30 dark:to-orange-900/30 border-l-4 border-amber-500 rounded-xl p-5 shadow-md transition-all duration-300">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-100 to-orange-100 dark:from-amber-800/50 dark:to-orange-800/50 flex items-center justify-center flex-shrink-0 shadow-sm">
                      <SearchIcon className="h-7 w-7 text-amber-600 dark:text-amber-300" />
                    </div>
                    <div>
                      <p className="text-amber-800 dark:text-amber-100 font-bold text-xl mb-1">
                        未找到匹配用户
                      </p>
                      <p className="text-amber-700 dark:text-amber-200 text-base">
                        没有找到匹配 "<span className="font-semibold text-amber-800 dark:text-amber-100">{searchQuery}</span>" 的用户
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setPreviousResultsCount(currentResultsCount);
                      setSearchQuery('');
                    }}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl shadow-lg hover:from-amber-400 hover:to-orange-400 hover:shadow-xl transition-all duration-200 text-base font-semibold active:scale-[0.98]"
                  >
                    <XIcon className="h-5 w-5" />
                    清除搜索
                  </button>
                </div>
                <div className="mt-4 pt-4 border-t border-amber-200/60 dark:border-amber-800/40">
                  <div className="inline-flex items-center gap-2 px-4 py-2 bg-amber-100/80 dark:bg-amber-800/30 rounded-lg">
                    <svg className="h-5 w-5 text-amber-600 dark:text-amber-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span className="text-amber-700 dark:text-amber-200 text-base font-medium">
                      全部共有 <span className="font-black text-lg text-amber-800 dark:text-amber-100">{getTotalUserCount}</span> 个用户
                    </span>
                  </div>
                </div>
              </div>
            )
          ) : previousResultsCount !== null && getTotalUserCount > 0 ? (
            <Transition
              show={true}
              enter="transition-all duration-500"
              enterFrom="opacity-0 transform -translate-y-4 scale-95"
              enterTo="opacity-100 transform translate-y-0 scale-100"
              leave="transition-all duration-300"
              leaveFrom="opacity-100"
              leaveTo="opacity-0"
            >
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/30 dark:to-indigo-900/30 border-l-4 border-blue-500 rounded-xl p-5 shadow-md">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-100 to-indigo-100 dark:from-blue-800/50 dark:to-indigo-800/50 flex items-center justify-center flex-shrink-0 shadow-sm">
                    <svg className="h-7 w-7 text-blue-600 dark:text-blue-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-blue-800 dark:text-blue-100 font-bold text-xl mb-1">
                      已清除搜索条件
                    </p>
                    <p className="text-blue-700 dark:text-blue-200 text-base">
                      显示全部 <span className="text-2xl font-black text-blue-600 dark:text-blue-400">{getTotalUserCount}</span> 个用户
                    </p>
                  </div>
                </div>
              </div>
            </Transition>
          ) : null}
        </div>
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
                          <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-1 sm:space-x-2">
                            <button
                              onClick={() => handleEditGrant(user)}
                              className="flex items-center justify-center px-3 sm:px-2 py-2.5 sm:py-1.5 text-blue-400 hover:text-blue-200 bg-blue-600/20 hover:bg-blue-600/40 rounded-xl sm:rounded-lg transition-all duration-200 shadow-sm hover:shadow-md border border-blue-500/30 hover:border-blue-400/50 sm:border-0 sm:shadow-none sm:bg-transparent active:scale-[0.95]"
                              title={user.roleKeys && user.roleKeys.length > 0 ? "编辑角色" : "添加角色"}
                            >
                              <div className="w-5 h-5 rounded-full bg-blue-500/20 flex items-center justify-center sm:w-auto sm:h-auto sm:bg-transparent sm:rounded-none">
                                <PencilIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                              </div>
                              <span className="sm:hidden ml-2 text-xs font-medium">编辑</span>
                            </button>
                            <button
                              onClick={() => handleDeleteGrant(user)}
                              className="flex items-center justify-center px-3 sm:px-2 py-2.5 sm:py-1.5 text-red-400 hover:text-red-200 bg-red-600/20 hover:bg-red-600/40 rounded-xl sm:rounded-lg transition-all duration-200 shadow-sm hover:shadow-md border border-red-500/30 hover:border-red-400/50 sm:border-0 sm:shadow-none sm:bg-transparent active:scale-[0.95]"
                              title="移除授权"
                            >
                              <div className="w-5 h-5 rounded-full bg-red-500/20 flex items-center justify-center sm:w-auto sm:h-auto sm:bg-transparent sm:rounded-none">
                                <TrashIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                              </div>
                              <span className="sm:hidden ml-2 text-xs font-medium">移除</span>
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
            <div className="fixed inset-0 bg-black bg-opacity-80" />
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
                <Dialog.Panel className="w-full max-w-sm transform overflow-hidden rounded-2xl bg-zitadelblue-700 border-2 border-blue-500/70 shadow-2xl transition-all">
                  <div className="p-4 sm:p-6">
                    <div className="flex items-center gap-4">
                      <div className="flex-shrink-0 w-14 h-14 rounded-2xl bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center">
                        <PencilIcon className="h-7 w-7 text-blue-600 dark:text-blue-300" />
                      </div>
                      <div className="text-left">
                        <Dialog.Title as="h3" className="text-lg font-semibold text-white">
                          确认修改角色
                        </Dialog.Title>
                        <p className="text-sm text-gray-300 mt-1">
                          <span className="font-medium text-white">{selectedGrant?.displayName}</span>
                        </p>
                      </div>
                    </div>
                    
                    <div className="mt-5 p-4 bg-zitadelblue-800/70 rounded-xl border border-zitadelblue-600">
                      <p className="text-sm text-gray-200 mb-3 font-medium">
                        角色变更详情：
                      </p>
                      
                      {getRoleChangesSummary() && (
                        <div className="space-y-3">
                          {getRoleChangesSummary()?.addedRoles.length > 0 && (
                            <div>
                              <p className="text-xs text-green-400 font-semibold mb-1.5 flex items-center gap-1">
                                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                </svg>
                                新增角色：
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {getRoleChangesSummary()?.addedRoles.map(role => (
                                  <span key={role} className="inline-flex items-center px-3 py-1 bg-green-500/20 text-green-300 rounded-lg text-sm font-medium border border-green-500/30">
                                    {role}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                          
                          {getRoleChangesSummary()?.removedRoles.length > 0 && (
                            <div>
                              <p className="text-xs text-red-400 font-semibold mb-1.5 flex items-center gap-1">
                                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                                </svg>
                                移除角色：
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {getRoleChangesSummary()?.removedRoles.map(role => (
                                  <span key={role} className="inline-flex items-center px-3 py-1 bg-red-500/20 text-red-300 rounded-lg text-sm font-medium border border-red-500/30 line-through opacity-80">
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
                  
                  <div className="border-t-2 border-zitadelblue-600/50 p-4 sm:p-6">
                    <div className="flex flex-col gap-3">
                      <button
                        type="button"
                        className={`w-full inline-flex justify-center items-center rounded-xl border-2 border-transparent px-6 py-3.5 text-base font-semibold text-white shadow-lg focus:outline-none focus:ring-4 focus:ring-offset-2 focus:ring-offset-zitadelblue-700 transition-all duration-200 ${
                          isUpdating 
                            ? 'bg-blue-700 cursor-wait' 
                            : 'bg-blue-600 hover:bg-blue-500 hover:shadow-xl hover:scale-[1.01] focus:ring-blue-500/50 active:scale-[0.99]'
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                        onClick={updateUserGrant}
                        disabled={isUpdating}
                      >
                        {isUpdating ? (
                          <>
                            <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span className="tracking-wide">正在更新...</span>
                          </>
                        ) : (
                          <>
                            <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center mr-2">
                              <CheckIcon className="w-4 h-4" />
                            </div>
                            <span className="tracking-wide">确认修改</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        className="w-full inline-flex justify-center items-center rounded-xl border-2 border-zitadelblue-500/50 bg-zitadelblue-700 px-6 py-3 text-base font-medium text-gray-200 shadow-sm hover:bg-zitadelblue-600 hover:border-zitadelblue-400 focus:outline-none focus:ring-4 focus:ring-zitadelaccent-500/30 focus:ring-offset-2 focus:ring-offset-zitadelblue-700 transition-all duration-200 active:scale-[0.99]"
                        onClick={() => !isUpdating && setEditConfirmOpen(false)}
                        disabled={isUpdating}
                      >
                        <span className="tracking-wide">返回编辑</span>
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
            <div className="fixed inset-0 bg-black bg-opacity-80" />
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
                <Dialog.Panel className="w-full max-w-sm transform overflow-hidden rounded-2xl bg-zitadelblue-700 border-2 border-red-500/70 shadow-2xl transition-all">
                  <div className="p-4 sm:p-6">
                    <div className="flex items-center gap-4">
                      <div className="flex-shrink-0 w-14 h-14 rounded-2xl bg-red-100 dark:bg-red-900/50 flex items-center justify-center">
                        <TrashIcon className="h-7 w-7 text-red-600 dark:text-red-300" />
                      </div>
                      <div className="text-left">
                        <Dialog.Title as="h3" className="text-lg font-semibold text-white">
                          确认移除用户授权
                        </Dialog.Title>
                        <p className="text-sm text-gray-300 mt-1">
                          <span className="font-medium text-white">{selectedGrant?.displayName}</span>
                        </p>
                      </div>
                    </div>
                    
                    <div className="mt-5 p-4 bg-red-900/20 rounded-xl border border-red-500/30">
                      <p className="text-sm text-gray-200 mb-2">
                        确定要移除 <span className="font-medium text-white">{selectedGrant?.displayName}</span> 对 
                        <span className="font-medium text-white"> {selectedGrant?.projectName}</span> 的访问权限吗？
                      </p>
                      <div className="flex items-start gap-2 mt-3 p-3 bg-red-500/10 rounded-lg">
                        <ExclamationIcon className="h-5 w-5 text-red-400 flex-shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm text-red-300 font-semibold">
                            此操作不可撤销
                          </p>
                          <p className="text-xs text-red-400/80 mt-0.5">
                            用户将立即失去该项目的所有访问权限
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="border-t-2 border-zitadelblue-600/50 p-4 sm:p-6">
                    <div className="flex flex-col gap-3">
                      <button
                        type="button"
                        className={`w-full inline-flex justify-center items-center rounded-xl border-2 border-transparent px-6 py-3.5 text-base font-semibold text-white shadow-lg focus:outline-none focus:ring-4 focus:ring-offset-2 focus:ring-offset-zitadelblue-700 transition-all duration-200 ${
                          isDeleting 
                            ? 'bg-red-700 cursor-wait' 
                            : 'bg-red-600 hover:bg-red-500 hover:shadow-xl hover:scale-[1.01] focus:ring-red-500/50 active:scale-[0.99]'
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                        onClick={deleteUserGrant}
                        disabled={isDeleting}
                      >
                        {isDeleting ? (
                          <>
                            <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span className="tracking-wide">正在移除...</span>
                          </>
                        ) : (
                          <>
                            <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center mr-2">
                              <TrashIcon className="w-4 h-4" />
                            </div>
                            <span className="tracking-wide">确认移除</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        className="w-full inline-flex justify-center items-center rounded-xl border-2 border-zitadelblue-500/50 bg-zitadelblue-700 px-6 py-3 text-base font-medium text-gray-200 shadow-sm hover:bg-zitadelblue-600 hover:border-zitadelblue-400 focus:outline-none focus:ring-4 focus:ring-zitadelaccent-500/30 focus:ring-offset-2 focus:ring-offset-zitadelblue-700 transition-all duration-200 active:scale-[0.99]"
                        onClick={() => !isDeleting && setDeleteModalOpen(false)}
                        disabled={isDeleting}
                      >
                        <span className="tracking-wide">取消</span>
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
