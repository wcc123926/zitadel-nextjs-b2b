import { Fragment, useState, useEffect, useMemo } from 'react';
import { Dialog, Transition } from '@headlessui/react';
import { XIcon, UserAddIcon, SearchIcon, CheckIcon, ExclamationIcon } from '@heroicons/react/outline';
import { getSession } from 'next-auth/react';
import orgStore from '../lib/org';

interface InviteUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUserCreated?: (userData: any) => void;
}

interface ToastMessage {
  type: 'success' | 'error';
  message: string;
}

interface ProjectOption {
  id: string;
  name: string;
  grantId: string;
}

export default function InviteUserModal({ isOpen, onClose, onUserCreated }: InviteUserModalProps) {
  const [formData, setFormData] = useState({
    username: '',
    givenName: '',
    familyName: '',
    email: '',
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  
  const [selectedProject, setSelectedProject] = useState<string>('');
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [availableProjects, setAvailableProjects] = useState<ProjectOption[]>([]);
  const [availableRoles, setAvailableRoles] = useState<string[]>([]);
  const [isLoadingProjects, setIsLoadingProjects] = useState(false);
  const [isLoadingRoles, setIsLoadingRoles] = useState(false);
  
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const org = orgStore((state) => (state as any).org);

  const fetcher = async (url: string, headers: Record<string, string> = {}) => {
    const session = (await getSession()) as any;
    return fetch(`${url}`, {
      method: 'GET',
      headers: {
        'content-Type': 'application/json',
        authorization: `Bearer ${session.accessToken}`,
        ...headers,
      },
    })
      .then((res) => res.json())
      .then((resp) => resp ?? [])
      .catch((error) => {
        console.error(error);
        return [];
      });
  };

  const fetchProjects = async () => {
    if (!org?.id) return;
    setIsLoadingProjects(true);
    try {
      const response = await fetcher('/api/grantedprojects', { orgid: org.id });
      const projects = response.result || response || [];
      const projectOptions: ProjectOption[] = projects.map((p: any) => ({
        id: p.projectId,
        name: p.projectName,
        grantId: p.grantId,
      }));
      setAvailableProjects(projectOptions);
    } catch (error) {
      console.error('Error fetching projects:', error);
      setAvailableProjects([]);
    } finally {
      setIsLoadingProjects(false);
    }
  };

  const fetchProjectRoles = async (projectId: string) => {
    if (!projectId || !org?.id) return;
    setIsLoadingRoles(true);
    try {
      const response = await fetcher(`/api/projectroles?projectId=${projectId}&orgId=${org.id}`);
      const roles = Array.isArray(response) ? response : [];
      setAvailableRoles(roles);
    } catch (error) {
      console.error('Error fetching project roles:', error);
      setAvailableRoles([]);
    } finally {
      setIsLoadingRoles(false);
    }
  };

  useEffect(() => {
    if (isOpen && org?.id) {
      fetchProjects();
    }
  }, [isOpen, org?.id]);

  useEffect(() => {
    if (selectedProject) {
      fetchProjectRoles(selectedProject);
      setSelectedRoles([]);
    } else {
      setAvailableRoles([]);
      setSelectedRoles([]);
    }
  }, [selectedProject]);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const validateField = (name: string, value: string): string => {
    switch (name) {
      case 'username':
        if (!value.trim()) return '用户名不能为空';
        if (value.trim().length < 2) return '用户名至少2个字符';
        return '';
      case 'givenName':
        if (!value.trim()) return '名不能为空';
        return '';
      case 'familyName':
        if (!value.trim()) return '姓不能为空';
        return '';
      case 'email':
        if (!value.trim()) return '邮箱地址不能为空';
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(value.trim())) return '请输入有效的邮箱地址';
        return '';
      case 'project':
        if (!value && availableProjects.length > 0) return '请选择一个项目';
        return '';
      case 'roles':
        if (selectedProject && value === '[]') return '请至少选择一个角色';
        return '';
      default:
        return '';
    }
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    const allTouched: Record<string, boolean> = {};
    
    const fieldsToValidate = ['username', 'givenName', 'familyName', 'email'];
    fieldsToValidate.forEach(field => {
      const error = validateField(field, formData[field as keyof typeof formData]);
      if (error) errors[field] = error;
      allTouched[field] = true;
    });
    
    if (availableProjects.length > 0) {
      const projectError = validateField('project', selectedProject);
      if (projectError) errors.project = projectError;
      allTouched.project = true;
      
      if (selectedProject) {
        const rolesError = validateField('roles', JSON.stringify(selectedRoles));
        if (rolesError) errors.roles = rolesError;
        allTouched.roles = true;
      }
    }
    
    setFormErrors(errors);
    setTouched(allTouched);
    
    return Object.keys(errors).length === 0;
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    setTouched(prev => ({ ...prev, [name]: true }));
    
    const error = validateField(name, value);
    setFormErrors(prev => ({ ...prev, [name]: error }));
    
    if (error) {
      setError('');
    }
  };

  const handleProjectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    setSelectedProject(value);
    setTouched(prev => ({ ...prev, project: true }));
    
    const error = validateField('project', value);
    setFormErrors(prev => ({ ...prev, project: error, roles: '' }));
  };

  const handleRoleChange = (role: string, checked: boolean) => {
    let newRoles: string[];
    if (checked) {
      newRoles = [...selectedRoles, role];
    } else {
      newRoles = selectedRoles.filter(r => r !== role);
    }
    setSelectedRoles(newRoles);
    setTouched(prev => ({ ...prev, roles: true }));
    
    const error = validateField('roles', JSON.stringify(newRoles));
    setFormErrors(prev => ({ ...prev, roles: error }));
  };

  const getSelectedProjectInfo = useMemo(() => {
    return availableProjects.find(p => p.id === selectedProject);
  }, [availableProjects, selectedProject]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const session = await getSession() as any;
      const response = await fetch('/api/users/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          username: formData.username.trim(),
          givenName: formData.givenName.trim(),
          familyName: formData.familyName.trim(),
          email: formData.email.trim(),
          orgId: org.id,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        const errorMessage = errorData.error || '创建用户时发生未知错误';
        setError(`创建用户失败: ${errorMessage}`);
        setToast({ type: 'error', message: `创建用户失败: ${errorMessage}` });
        return;
      }

      const userData = await response.json();
      
      const userInfo = {
        givenName: formData.givenName.trim(),
        familyName: formData.familyName.trim(),
        email: formData.email.trim(),
      };
      
      if (selectedProject && selectedRoles.length > 0 && getSelectedProjectInfo) {
        try {
          const grantResponse = await fetch('/api/usergrants/add', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              authorization: `Bearer ${session.accessToken}`,
            },
            body: JSON.stringify({
              userId: userData.userId,
              projectId: selectedProject,
              projectGrantId: getSelectedProjectInfo.grantId,
              roles: selectedRoles,
              orgId: org?.id,
            }),
          });
          
          if (!grantResponse.ok) {
            console.warn('用户创建成功，但添加授权失败');
          }
        } catch (grantError) {
          console.warn('添加用户授权时出错:', grantError);
        }
      }
      
      setFormData({
        username: '',
        givenName: '',
        familyName: '',
        email: '',
      });
      setSelectedProject('');
      setSelectedRoles([]);
      setFormErrors({});
      setTouched({});
      
      if (onUserCreated) {
        onUserCreated(userData);
      }
      
      setToast({ 
        type: 'success', 
        message: `成功邀请用户 ${userInfo.givenName} ${userInfo.familyName}！邀请邮件已发送至 ${userInfo.email}` 
      });
      
      setTimeout(() => {
        onClose();
      }, 1500);
      
    } catch (error) {
      console.error('创建用户时出错:', error);
      const errorMessage = error instanceof Error ? error.message : '请稍后重试';
      setError(`创建用户失败: ${errorMessage}`);
      setToast({ type: 'error', message: `创建用户失败: ${errorMessage}` });
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setFormData({
      username: '',
      givenName: '',
      familyName: '',
      email: '',
    });
    setSelectedProject('');
    setSelectedRoles([]);
    setError('');
    setFormErrors({});
    setTouched({});
    setIsLoading(false);
    setToast(null);
    onClose();
  };

  const InputField = ({ 
    name, 
    label, 
    type = 'text', 
    placeholder, 
    required = true 
  }: { 
    name: string; 
    label: string; 
    type?: string; 
    placeholder: string; 
    required?: boolean;
  }) => {
    const hasError = touched[name] && formErrors[name];
    const isValid = touched[name] && !formErrors[name] && formData[name as keyof typeof formData];
    
    return (
      <div>
        <label className="block text-sm font-semibold text-gray-100 mb-1.5">
          {label} {required && <span className="text-red-400 ml-1">*</span>}
        </label>
        <div className="relative">
          <input
            type={type}
            name={name}
            value={formData[name as keyof typeof formData]}
            onChange={handleInputChange}
            onBlur={() => setTouched(prev => ({ ...prev, [name]: true }))}
            disabled={isLoading}
            className={`w-full rounded-xl border-2 bg-zitadelblue-800 text-white shadow-md focus:ring-4 text-base px-4 py-3 transition-all duration-200 placeholder-gray-400 ${
              hasError 
                ? 'border-red-500 focus:border-red-500 focus:ring-red-500/30 shadow-red-500/20' 
                : isValid
                  ? 'border-green-500 focus:border-green-500 focus:ring-green-500/30 shadow-green-500/20'
                  : 'border-zitadelblue-600 focus:border-zitadelaccent-500 focus:ring-zitadelaccent-500/30 hover:border-zitadelblue-500'
            } ${
              isLoading ? 'opacity-60 cursor-not-allowed' : ''
            }`}
            placeholder={placeholder}
            required={required}
          />
          {hasError && (
            <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
              <div className="w-7 h-7 rounded-full bg-red-500/20 flex items-center justify-center">
                <ExclamationIcon className="h-4 w-4 text-red-400" />
              </div>
            </div>
          )}
          {isValid && (
            <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
              <div className="w-7 h-7 rounded-full bg-green-500/20 flex items-center justify-center">
                <CheckIcon className="h-4 w-4 text-green-400" />
              </div>
            </div>
          )}
        </div>
        {hasError && (
          <div className="mt-2 flex items-start gap-1.5">
            <ExclamationIcon className="h-4 w-4 text-red-400 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-300 font-medium">
              {formErrors[name]}
            </p>
          </div>
        )}
        {isValid && !hasError && (
          <div className="mt-2 flex items-center gap-1.5">
            <CheckIcon className="h-4 w-4 text-green-400 flex-shrink-0" />
            <p className="text-sm text-green-300 font-medium">
              格式正确
            </p>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {toast && (
        <div className="fixed top-6 right-6 z-50 max-w-md w-full">
          <Transition
            show={true}
            enter="transition-all duration-300"
            enterFrom="opacity-0 transform translate-x-full scale-95"
            enterTo="opacity-100 transform translate-x-0 scale-100"
            leave="transition-all duration-200"
            leaveFrom="opacity-100 transform translate-x-0 scale-100"
            leaveTo="opacity-0 transform translate-x-full scale-95"
          >
            <div className={`rounded-2xl p-5 shadow-2xl border-2 ${
              toast.type === 'success' 
                ? 'bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900 dark:to-emerald-900 border-green-500 text-green-900 dark:text-green-100' 
                : 'bg-gradient-to-r from-red-50 to-rose-50 dark:from-red-900 dark:to-rose-900 border-red-500 text-red-900 dark:text-red-100'
            }`}>
              <div className="flex items-start gap-4">
                <div className={`flex-shrink-0 w-12 h-12 rounded-2xl flex items-center justify-center ${
                  toast.type === 'success' 
                    ? 'bg-gradient-to-br from-green-100 to-emerald-100 dark:from-green-800 dark:to-emerald-800' 
                    : 'bg-gradient-to-br from-red-100 to-rose-100 dark:from-red-800 dark:to-rose-800'
                }`}>
                  {toast.type === 'success' ? (
                    <CheckIcon className="h-7 w-7 text-green-600 dark:text-green-300" />
                  ) : (
                    <ExclamationIcon className="h-7 w-7 text-red-600 dark:text-red-300" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-lg font-bold mb-1">
                    {toast.type === 'success' ? '🎉 邀请成功' : '❌ 邀请失败'}
                  </p>
                  <p className="text-base opacity-90 break-words">
                    {toast.message}
                  </p>
                </div>
                <button
                  onClick={() => setToast(null)}
                  className={`flex-shrink-0 p-2 rounded-xl transition-all duration-200 ${
                    toast.type === 'success' 
                      ? 'hover:bg-green-100 dark:hover:bg-green-800/50' 
                      : 'hover:bg-red-100 dark:hover:bg-red-800/50'
                  }`}
                >
                  <XIcon className="h-5 w-5" />
                </button>
              </div>
            </div>
          </Transition>
        </div>
      )}

      <Transition appear show={isOpen} as={Fragment}>
        <Dialog as="div" className="relative z-10" onClose={handleClose}>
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
                <Dialog.Panel className="w-full max-w-lg transform overflow-hidden rounded-2xl bg-zitadelblue-700 border border-zitadelblue-600 p-3 sm:p-6 text-left align-middle shadow-xl transition-all max-h-screen overflow-y-auto">
                  <div className="flex justify-between items-start mb-3 sm:mb-4">
                    <Dialog.Title as="h3" className="text-base sm:text-lg font-medium leading-6 text-white pr-2 sm:pr-4">
                      邀请新团队成员
                    </Dialog.Title>
                    <button
                      onClick={handleClose}
                      className="text-gray-400 hover:text-gray-200 flex-shrink-0 p-1"
                      disabled={isLoading}
                    >
                      <XIcon className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="mt-1 sm:mt-2">
                    <p className="text-xs sm:text-sm text-gray-300">
                      添加新用户到 {org?.name || '组织'}
                    </p>
                  </div>

                  {error && (
                    <div className="mt-3 p-3 rounded-md bg-red-900/30 border border-red-700">
                      <div className="flex">
                        <div className="flex-shrink-0">
                          <ExclamationIcon className="h-5 w-5 text-red-400" />
                        </div>
                        <div className="ml-3">
                          <p className="text-sm text-red-200">
                            {error}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="mt-3 sm:mt-4 space-y-3 sm:space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                      <InputField 
                        name="givenName" 
                        label="名" 
                        placeholder="例如：明" 
                      />
                      <InputField 
                        name="familyName" 
                        label="姓" 
                        placeholder="例如：张" 
                      />
                    </div>

                    <InputField 
                      name="username" 
                      label="用户名" 
                      placeholder="例如：zhangming" 
                    />

                    <InputField 
                      name="email" 
                      label="邮箱地址" 
                      type="email"
                      placeholder="例如：zhangming@company.com" 
                    />

                    {formData.givenName && formData.familyName && (
                      <div className="p-2 sm:p-3 bg-zitadelblue-800 border border-zitadelblue-600 rounded-md">
                        <p className="text-xs sm:text-sm text-gray-300">
                          显示名称: <span className="font-medium text-white">{formData.givenName} {formData.familyName}</span>
                        </p>
                      </div>
                    )}

                    {availableProjects.length > 0 && (
                      <div className="pt-3 border-t border-zitadelblue-600">
                        <p className="text-xs sm:text-sm text-gray-400 mb-3">
                          可选：为用户分配项目角色（也可以稍后添加）
                        </p>
                        
                        <div className="mb-4">
                          <label className="block text-sm font-medium text-gray-200 mb-1">
                            选择项目
                          </label>
                          <div className="relative">
                            <select
                              value={selectedProject}
                              onChange={handleProjectChange}
                              onBlur={() => setTouched(prev => ({ ...prev, project: true }))}
                              disabled={isLoadingProjects || isLoading}
                              className={`w-full rounded-md border bg-zitadelblue-800 text-white shadow-sm focus:ring-2 text-sm sm:text-base appearance-none pr-10 ${
                                touched.project && formErrors.project
                                  ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                                  : selectedProject
                                    ? 'border-green-500 focus:border-green-500 focus:ring-green-500'
                                    : 'border-zitadelblue-600 focus:border-zitadelaccent-500 focus:ring-zitadelaccent-500'
                              }`}
                            >
                              <option value="">-- 选择项目（可选）--</option>
                              {availableProjects.map((project) => (
                                <option key={project.id} value={project.id}>
                                  {project.name}
                                </option>
                              ))}
                            </select>
                            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                              <svg className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </div>
                          </div>
                          {touched.project && formErrors.project && (
                            <p className="mt-1 text-xs text-red-400 flex items-center">
                              <ExclamationIcon className="h-3 w-3 mr-1" />
                              {formErrors.project}
                            </p>
                          )}
                        </div>

                        {selectedProject && (
                          <div>
                            <label className="block text-sm font-medium text-gray-200 mb-2">
                              选择角色 <span className="text-red-400">*</span>
                            </label>
                            {isLoadingRoles ? (
                              <div className="flex items-center text-sm text-gray-400">
                                <svg className="animate-spin -ml-1 mr-2 h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                加载角色中...
                              </div>
                            ) : availableRoles.length > 0 ? (
                              <div className="space-y-2 sm:space-y-3">
                                {availableRoles.map((role) => (
                                  <label 
                                    key={role} 
                                    className={`flex items-center p-2 sm:p-3 rounded-md border cursor-pointer transition-colors ${
                                      selectedRoles.includes(role)
                                        ? 'bg-zitadelaccent-500/20 border-zitadelaccent-500'
                                        : 'bg-zitadelblue-800 border-zitadelblue-600 hover:border-zitadelblue-500'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={selectedRoles.includes(role)}
                                      onChange={(e) => handleRoleChange(role, e.target.checked)}
                                      className="mr-2 sm:mr-3 rounded border-zitadelblue-600 bg-zitadelblue-800 text-zitadelaccent-500 focus:ring-zitadelaccent-500"
                                    />
                                    <span className="text-white text-sm sm:text-base">{role}</span>
                                  </label>
                                ))}
                              </div>
                            ) : (
                              <p className="text-sm text-gray-400">该项目暂无可用角色</p>
                            )}
                            {touched.roles && formErrors.roles && (
                              <p className="mt-2 text-xs text-red-400 flex items-center">
                                <ExclamationIcon className="h-3 w-3 mr-1" />
                                {formErrors.roles}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-6 pt-4 border-t-2 border-zitadelblue-600/50">
                      <div className="flex flex-col gap-2.5">
                        <button
                          type="submit"
                          className={`w-full inline-flex justify-center items-center rounded-xl border-2 border-transparent px-6 py-3.5 text-base font-semibold text-white shadow-lg focus:outline-none focus:ring-4 focus:ring-offset-2 focus:ring-offset-zitadelblue-700 transition-all duration-200 ${
                            isLoading 
                              ? 'bg-green-700 cursor-wait' 
                              : 'bg-green-600 hover:bg-green-500 hover:shadow-xl hover:scale-[1.01] focus:ring-green-500/50 active:scale-[0.99]'
                          } disabled:opacity-50 disabled:cursor-not-allowed`}
                          disabled={isLoading}
                        >
                          {isLoading ? (
                            <>
                              <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                              </svg>
                              <span className="tracking-wide">正在邀请用户...</span>
                            </>
                          ) : (
                            <>
                              <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center mr-2">
                                <UserAddIcon className="w-4 h-4" />
                              </div>
                              <span className="tracking-wide">邀请用户</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handleClose}
                          className="w-full inline-flex justify-center items-center rounded-xl border-2 border-zitadelblue-500/50 bg-zitadelblue-700 px-6 py-3 text-base font-medium text-gray-200 shadow-sm hover:bg-zitadelblue-600 hover:border-zitadelblue-400 focus:outline-none focus:ring-4 focus:ring-zitadelaccent-500/30 focus:ring-offset-2 focus:ring-offset-zitadelblue-700 transition-all duration-200 active:scale-[0.99]"
                          disabled={isLoading}
                        >
                          <span className="tracking-wide">取消</span>
                        </button>
                      </div>
                    </div>
                  </form>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition>
    </>
  );
}
