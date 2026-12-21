'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Plus, RotateCcw, Search } from 'lucide-react';
import { useDashboardSession } from '@/components/layout/DashboardShell';
import {
  AlertBanner,
  Badge,
  Button,
  DataTable,
  PageHeader,
  SelectInput,
  TextInput,
  type DataTableColumn,
} from '@/components/ui';
import type { PaginatedResult } from '@/types/api';
import type {
  CourseDetail,
  CourseListItem,
  ProgramDetail,
  ProgramListItem,
} from '@/services/catalog.service';
import { CourseDetailView, toggleCourseActiveState } from './CourseDetailView';
import { CourseForm } from './CourseForm';
import { formatDurationWeeks, formatVnd, readApiResponse } from './format';
import { ProgramDetailView, toggleProgramActiveState } from './ProgramDetailView';
import { ProgramForm } from './ProgramForm';

type CatalogTab = 'courses' | 'programs';
type StatusFilter = 'all' | 'active' | 'inactive';

type ActiveView =
  | { kind: 'list' }
  | { kind: 'course-detail'; courseId: string }
  | { kind: 'course-create'; defaultProgramId?: string }
  | { kind: 'course-edit'; course: CourseListItem }
  | { kind: 'program-detail'; programId: string }
  | { kind: 'program-create' }
  | { kind: 'program-edit'; program: ProgramListItem };

const PAGE_SIZE = 10;

export function CatalogWorkspace() {
  const session = useDashboardSession();
  const canWrite = session.role === 'academic';

  const [activeTab, setActiveTab] = useState<CatalogTab>('courses');
  const [view, setView] = useState<ActiveView>({ kind: 'list' });
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Bộ lọc tab Khóa học
  const [courseSearch, setCourseSearch] = useState('');
  const [debouncedCourseSearch, setDebouncedCourseSearch] = useState('');
  const [courseProgramFilter, setCourseProgramFilter] = useState('');
  const [courseStatusFilter, setCourseStatusFilter] =
    useState<StatusFilter>('all');
  const [coursePage, setCoursePage] = useState(1);

  // Bộ lọc tab Chương trình
  const [programSearch, setProgramSearch] = useState('');
  const [debouncedProgramSearch, setDebouncedProgramSearch] = useState('');
  const [programStatusFilter, setProgramStatusFilter] =
    useState<StatusFilter>('all');
  const [programPage, setProgramPage] = useState(1);

  // Dữ liệu danh sách
  const [coursesResult, setCoursesResult] =
    useState<PaginatedResult<CourseListItem> | null>(null);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [coursesError, setCoursesError] = useState<string | null>(null);

  const [programsResult, setProgramsResult] =
    useState<PaginatedResult<ProgramListItem> | null>(null);
  const [programsLoading, setProgramsLoading] = useState(true);
  const [programsError, setProgramsError] = useState<string | null>(null);

  const [allPrograms, setAllPrograms] = useState<ProgramListItem[]>([]);

  // Dữ liệu chi tiết
  const [courseDetail, setCourseDetail] = useState<CourseDetail | null>(null);
  const [courseDetailLoading, setCourseDetailLoading] = useState(false);
  const [courseDetailError, setCourseDetailError] = useState<string | null>(
    null
  );

  const [programDetail, setProgramDetail] = useState<ProgramDetail | null>(
    null
  );
  const [programDetailLoading, setProgramDetailLoading] = useState(false);
  const [programDetailError, setProgramDetailError] = useState<string | null>(
    null
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedCourseSearch(courseSearch);
      setCoursePage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [courseSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedProgramSearch(programSearch);
      setProgramPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [programSearch]);

  const [coursesReloadTick, setCoursesReloadTick] = useState(0);
  const [programsReloadTick, setProgramsReloadTick] = useState(0);

  const fetchAllProgramsOptions = useCallback(async () => {
    const response = await fetch('/api/programs?page=1&pageSize=100');
    return readApiResponse<PaginatedResult<ProgramListItem>>(response);
  }, []);

  const refreshAllProgramsOptions = useCallback(async () => {
    const result = await fetchAllProgramsOptions();
    if (result.ok) {
      setAllPrograms(result.data.items);
    }
  }, [fetchAllProgramsOptions]);

  const fetchCoursesData = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(coursePage),
      pageSize: String(PAGE_SIZE),
    });
    if (debouncedCourseSearch.trim()) {
      params.set('search', debouncedCourseSearch.trim());
    }
    if (courseProgramFilter) {
      params.set('program_id', courseProgramFilter);
    }
    if (courseStatusFilter !== 'all') {
      params.set(
        'is_active',
        courseStatusFilter === 'active' ? 'true' : 'false'
      );
    }

    const response = await fetch(`/api/courses?${params.toString()}`);
    return readApiResponse<PaginatedResult<CourseListItem>>(response);
  }, [coursePage, debouncedCourseSearch, courseProgramFilter, courseStatusFilter]);

  const fetchProgramsData = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(programPage),
      pageSize: String(PAGE_SIZE),
    });
    if (debouncedProgramSearch.trim()) {
      params.set('search', debouncedProgramSearch.trim());
    }
    if (programStatusFilter !== 'all') {
      params.set(
        'is_active',
        programStatusFilter === 'active' ? 'true' : 'false'
      );
    }

    const response = await fetch(`/api/programs?${params.toString()}`);
    return readApiResponse<PaginatedResult<ProgramListItem>>(response);
  }, [programPage, debouncedProgramSearch, programStatusFilter]);

  const fetchCourseDetail = useCallback(async (courseId: string) => {
    setCourseDetailLoading(true);
    setCourseDetailError(null);
    try {
      const response = await fetch(`/api/courses/${courseId}`);
      const result = await readApiResponse<CourseDetail>(response);
      if (!result.ok) {
        setCourseDetailError(result.error.message);
        return;
      }
      setCourseDetail(result.data);
    } catch {
      setCourseDetailError('Không thể tải chi tiết khóa học.');
    } finally {
      setCourseDetailLoading(false);
    }
  }, []);

  const fetchProgramDetail = useCallback(async (programId: string) => {
    setProgramDetailLoading(true);
    setProgramDetailError(null);
    try {
      const response = await fetch(`/api/programs/${programId}`);
      const result = await readApiResponse<ProgramDetail>(response);
      if (!result.ok) {
        setProgramDetailError(result.error.message);
        return;
      }
      setProgramDetail(result.data);
    } catch {
      setProgramDetailError('Không thể tải chi tiết chương trình.');
    } finally {
      setProgramDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAllProgramsOptions()
      .then((result) => {
        if (active && result.ok) {
          setAllPrograms(result.data.items);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [fetchAllProgramsOptions]);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(async () => {
        if (!active) {
          return;
        }
        setCoursesLoading(true);
        setCoursesError(null);
        const result = await fetchCoursesData();
        if (!active) {
          return;
        }
        if (!result.ok) {
          setCoursesError(result.error.message);
        } else {
          setCoursesResult(result.data);
        }
      })
      .catch(() => {
        if (active) {
          setCoursesError('Không thể tải danh sách khóa học. Vui lòng thử lại.');
        }
      })
      .finally(() => {
        if (active) {
          setCoursesLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [fetchCoursesData, coursesReloadTick]);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(async () => {
        if (!active) {
          return;
        }
        setProgramsLoading(true);
        setProgramsError(null);
        const result = await fetchProgramsData();
        if (!active) {
          return;
        }
        if (!result.ok) {
          setProgramsError(result.error.message);
        } else {
          setProgramsResult(result.data);
        }
      })
      .catch(() => {
        if (active) {
          setProgramsError(
            'Không thể tải danh sách chương trình. Vui lòng thử lại.'
          );
        }
      })
      .finally(() => {
        if (active) {
          setProgramsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [fetchProgramsData, programsReloadTick]);

  function openCourseDetail(courseId: string, successMsg?: string) {
    setBannerMessage(successMsg ?? null);
    setBannerError(null);
    setView({ kind: 'course-detail', courseId });
    void fetchCourseDetail(courseId);
  }

  function openProgramDetail(programId: string, successMsg?: string) {
    setBannerMessage(successMsg ?? null);
    setBannerError(null);
    setView({ kind: 'program-detail', programId });
    void fetchProgramDetail(programId);
  }

  function handleTabChange(nextTab: CatalogTab) {
    setActiveTab(nextTab);
    setBannerMessage(null);
    setBannerError(null);
    setView({ kind: 'list' });
  }

  if (view.kind === 'course-detail') {
    return (
      <CourseDetailView
        course={courseDetail}
        loading={courseDetailLoading}
        error={courseDetailError}
        successMessage={bannerMessage}
        canWrite={canWrite}
        onBack={() => {
          setBannerMessage(null);
          setView({ kind: 'list' });
        }}
        onRetry={() => void fetchCourseDetail(view.courseId)}
        onEdit={() => {
          if (courseDetail) {
            setBannerMessage(null);
            setView({ kind: 'course-edit', course: courseDetail });
          }
        }}
        onToggleActive={async (nextActive) => {
          const res = await toggleCourseActiveState(view.courseId, nextActive);
          if (!res.ok) {
            setCourseDetailError(res.error.message);
            return;
          }
          const msg = nextActive
            ? 'Khóa học đã được kích hoạt lại.'
            : 'Đã ngừng hoạt động khóa học. Dữ liệu lớp và đăng ký đã có vẫn được giữ lại.';
          await Promise.all([
            fetchCourseDetail(view.courseId),
            refreshAllProgramsOptions(),
          ]);
          setCoursesReloadTick((t) => t + 1);
          setProgramsReloadTick((t) => t + 1);
          setBannerMessage(msg);
        }}
        onDismissSuccess={() => setBannerMessage(null)}
      />
    );
  }

  if (view.kind === 'course-create' || view.kind === 'course-edit') {
    return (
      <CourseForm
        mode={view.kind === 'course-create' ? 'create' : 'edit'}
        programs={allPrograms}
        initialCourse={view.kind === 'course-edit' ? view.course : null}
        defaultProgramId={
          view.kind === 'course-create' ? view.defaultProgramId : undefined
        }
        onCancel={() => setView({ kind: 'list' })}
        onSaved={(savedCourse, message) => {
          setCoursesReloadTick((t) => t + 1);
          setProgramsReloadTick((t) => t + 1);
          void refreshAllProgramsOptions();
          openCourseDetail(savedCourse.id, message);
        }}
      />
    );
  }

  if (view.kind === 'program-detail') {
    return (
      <ProgramDetailView
        program={programDetail}
        loading={programDetailLoading}
        error={programDetailError}
        successMessage={bannerMessage}
        canWrite={canWrite}
        onBack={() => {
          setBannerMessage(null);
          setActiveTab('programs');
          setView({ kind: 'list' });
        }}
        onRetry={() => void fetchProgramDetail(view.programId)}
        onEdit={() => {
          if (programDetail) {
            setBannerMessage(null);
            setView({ kind: 'program-edit', program: programDetail });
          }
        }}
        onAddCourse={(programId) => {
          setBannerMessage(null);
          setActiveTab('courses');
          setView({ kind: 'course-create', defaultProgramId: programId });
        }}
        onSelectCourse={(course) => openCourseDetail(course.id)}
        onToggleActive={async (nextActive) => {
          const res = await toggleProgramActiveState(view.programId, nextActive);
          if (!res.ok) {
            setProgramDetailError(res.error.message);
            return;
          }
          const msg = nextActive
            ? 'Chương trình đã được kích hoạt lại.'
            : 'Đã ngừng hoạt động chương trình đào tạo.';
          await Promise.all([
            fetchProgramDetail(view.programId),
            refreshAllProgramsOptions(),
          ]);
          setProgramsReloadTick((t) => t + 1);
          setCoursesReloadTick((t) => t + 1);
          setBannerMessage(msg);
        }}
        onDismissSuccess={() => setBannerMessage(null)}
      />
    );
  }

  if (view.kind === 'program-create' || view.kind === 'program-edit') {
    return (
      <ProgramForm
        mode={view.kind === 'program-create' ? 'create' : 'edit'}
        initialProgram={view.kind === 'program-edit' ? view.program : null}
        onCancel={() => {
          setActiveTab('programs');
          setView({ kind: 'list' });
        }}
        onSaved={(savedProgram, message) => {
          setProgramsReloadTick((t) => t + 1);
          void refreshAllProgramsOptions();
          openProgramDetail(savedProgram.id, message);
        }}
      />
    );
  }

  const courses = coursesResult?.items ?? [];
  const coursesPagination = coursesResult?.pagination;
  const hasCourseFilter =
    debouncedCourseSearch.trim() !== '' ||
    courseProgramFilter !== '' ||
    courseStatusFilter !== 'all';

  const programs = programsResult?.items ?? [];
  const programsPagination = programsResult?.pagination;
  const hasProgramFilter =
    debouncedProgramSearch.trim() !== '' || programStatusFilter !== 'all';

  const courseColumns: readonly DataTableColumn<CourseListItem>[] = [
    {
      key: 'name',
      header: 'Khóa học / Chương trình',
      cell: (row) => (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openCourseDetail(row.id)}
              className="text-left font-semibold text-[var(--foreground)] transition-colors hover:text-[var(--primary)]"
            >
              {row.name}
            </button>
            <Badge variant="info">{row.code}</Badge>
          </div>
          <p className="text-xs text-[var(--muted-foreground)]">
            {row.program_name}
            {!row.program_is_active ? ' (Chương trình ngừng hoạt động)' : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'level',
      header: 'Trình độ / Thời lượng',
      cell: (row) => (
        <div className="space-y-0.5">
          <p className="font-medium text-[var(--foreground)]">{row.level}</p>
          <p className="text-xs text-[var(--muted-foreground)]">
            {formatDurationWeeks(row.duration_weeks)}
          </p>
        </div>
      ),
    },
    {
      key: 'price',
      header: 'Học phí',
      align: 'right',
      cell: (row) => (
        <span className="whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
          {formatVnd(row.list_price)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      align: 'center',
      cell: (row) => (
        <Badge variant={row.is_active ? 'success' : 'neutral'}>
          {row.is_active ? 'Đang hoạt động' : 'Ngừng hoạt động'}
        </Badge>
      ),
    },
    {
      key: 'action',
      header: <span className="sr-only">Chi tiết</span>,
      align: 'right',
      cell: (row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => openCourseDetail(row.id)}
          aria-label={`Xem chi tiết khóa học ${row.name}`}
        >
          <span>Chi tiết</span>
          <ChevronRight className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  const programColumns: readonly DataTableColumn<ProgramListItem>[] = [
    {
      key: 'name',
      header: 'Chương trình đào tạo',
      cell: (row) => (
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => openProgramDetail(row.id)}
            className="text-left font-semibold text-[var(--foreground)] transition-colors hover:text-[var(--primary)]"
          >
            {row.name}
          </button>
          {row.description && (
            <p className="line-clamp-1 text-xs text-[var(--muted-foreground)]">
              {row.description}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'courses',
      header: 'Khóa học',
      cell: (row) => (
        <div className="space-y-0.5">
          <p className="font-medium tabular-nums text-[var(--foreground)]">
            {row.course_count} khóa học
          </p>
          <p className="text-xs tabular-nums text-[var(--muted-foreground)]">
            {row.active_course_count} đang hoạt động
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      align: 'center',
      cell: (row) => (
        <Badge variant={row.is_active ? 'success' : 'neutral'}>
          {row.is_active ? 'Đang hoạt động' : 'Ngừng hoạt động'}
        </Badge>
      ),
    },
    {
      key: 'action',
      header: <span className="sr-only">Chi tiết</span>,
      align: 'right',
      cell: (row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => openProgramDetail(row.id)}
          aria-label={`Xem chi tiết chương trình ${row.name}`}
        >
          <span>Chi tiết</span>
          <ChevronRight className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={activeTab === 'courses' ? 'Khóa học' : 'Chương trình'}
        description="Quản lý danh mục chương trình đào tạo, trình độ, thời lượng và học phí niêm yết."
        badge={!canWrite ? <Badge variant="neutral">Chỉ xem</Badge> : undefined}
        actions={
          canWrite ? (
            activeTab === 'courses' ? (
              <Button
                variant="primary"
                onClick={() => setView({ kind: 'course-create' })}
              >
                <Plus className="h-4 w-4" />
                <span>Thêm khóa học</span>
              </Button>
            ) : (
              <Button
                variant="primary"
                onClick={() => setView({ kind: 'program-create' })}
              >
                <Plus className="h-4 w-4" />
                <span>Thêm chương trình</span>
              </Button>
            )
          ) : undefined
        }
      />

      {bannerError && (
        <AlertBanner
          variant="error"
          message={bannerError}
          onDismiss={() => setBannerError(null)}
        />
      )}

      {bannerMessage && (
        <AlertBanner
          variant="success"
          message={bannerMessage}
          onDismiss={() => setBannerMessage(null)}
        />
      )}

      <div
        role="tablist"
        aria-label="Danh mục đào tạo"
        className="glass-decorative inline-flex w-fit rounded-full p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'courses'}
          onClick={() => handleTabChange('courses')}
          className={`rounded-full px-5 py-1.5 text-sm font-semibold transition-all ${
            activeTab === 'courses'
              ? 'bg-white text-[var(--primary)] shadow-xs'
              : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
          }`}
        >
          Khóa học
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'programs'}
          onClick={() => handleTabChange('programs')}
          className={`rounded-full px-5 py-1.5 text-sm font-semibold transition-all ${
            activeTab === 'programs'
              ? 'bg-white text-[var(--primary)] shadow-xs'
              : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
          }`}
        >
          Chương trình
        </button>
      </div>

      {activeTab === 'courses' ? (
        <div className="space-y-4">
          <div className="glass-decorative rounded-2xl p-3.5">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-6">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
                <TextInput
                  aria-label="Tìm theo tên hoặc mã khóa học"
                  value={courseSearch}
                  onChange={(event) => setCourseSearch(event.target.value)}
                  placeholder="Tìm theo mã, tên khóa học hoặc trình độ..."
                  className="pl-10"
                />
              </div>

              <div className="md:col-span-3">
                <SelectInput
                  aria-label="Lọc theo chương trình"
                  value={courseProgramFilter}
                  onChange={(event) => {
                    setCourseProgramFilter(event.target.value);
                    setCoursePage(1);
                  }}
                >
                  <option value="">Mọi chương trình</option>
                  {allPrograms.map((program) => (
                    <option key={program.id} value={program.id}>
                      {program.name}
                      {program.is_active ? '' : ' (Ngừng hoạt động)'}
                    </option>
                  ))}
                </SelectInput>
              </div>

              <div className="md:col-span-3">
                <SelectInput
                  aria-label="Lọc theo trạng thái"
                  value={courseStatusFilter}
                  onChange={(event) => {
                    setCourseStatusFilter(event.target.value as StatusFilter);
                    setCoursePage(1);
                  }}
                >
                  <option value="all">Mọi trạng thái</option>
                  <option value="active">Đang hoạt động</option>
                  <option value="inactive">Ngừng hoạt động</option>
                </SelectInput>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-[var(--muted-foreground)]">
            <p className="font-semibold tabular-nums">
              {coursesPagination ? `${coursesPagination.total} khóa học` : ''}
            </p>
            {hasCourseFilter && (
              <button
                type="button"
                onClick={() => {
                  setCourseSearch('');
                  setDebouncedCourseSearch('');
                  setCourseProgramFilter('');
                  setCourseStatusFilter('all');
                  setCoursePage(1);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-[var(--primary)] transition-colors hover:bg-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Xóa bộ lọc</span>
              </button>
            )}
          </div>

          <DataTable
            columns={courseColumns}
            data={courses}
            rowKey={(row) => row.id}
            loading={coursesLoading}
            error={coursesError}
            onRetry={() => setCoursesReloadTick((t) => t + 1)}
            caption="Danh sách khóa học"
            emptyTitle={
              hasCourseFilter
                ? 'Không tìm thấy khóa học phù hợp'
                : 'Chưa có khóa học'
            }
            emptyDescription={
              hasCourseFilter
                ? 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc chương trình/trạng thái.'
                : canWrite
                  ? 'Bắt đầu bằng cách thêm khóa học đầu tiên cho trung tâm.'
                  : 'Hiện chưa có khóa học nào trong danh mục.'
            }
            emptyAction={
              hasCourseFilter ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setCourseSearch('');
                    setDebouncedCourseSearch('');
                    setCourseProgramFilter('');
                    setCourseStatusFilter('all');
                    setCoursePage(1);
                  }}
                >
                  Xóa bộ lọc
                </Button>
              ) : canWrite ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setView({ kind: 'course-create' })}
                >
                  <Plus className="h-4 w-4" />
                  <span>Thêm khóa học</span>
                </Button>
              ) : undefined
            }
          />

          {coursesPagination && coursesPagination.totalPages > 1 && (
            <div className="glass-decorative flex items-center justify-between rounded-2xl px-4 py-3 text-sm">
              <span className="font-medium tabular-nums text-[var(--muted-foreground)]">
                Trang {coursesPagination.page} / {coursesPagination.totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={coursesPagination.page <= 1 || coursesLoading}
                  onClick={() =>
                    setCoursePage((prev) => Math.max(1, prev - 1))
                  }
                >
                  Trước
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={
                    coursesPagination.page >= coursesPagination.totalPages ||
                    coursesLoading
                  }
                  onClick={() => setCoursePage((prev) => prev + 1)}
                >
                  Sau
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="glass-decorative rounded-2xl p-3.5">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-9">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
                <TextInput
                  aria-label="Tìm chương trình"
                  value={programSearch}
                  onChange={(event) => setProgramSearch(event.target.value)}
                  placeholder="Tìm theo tên hoặc mô tả chương trình..."
                  className="pl-10"
                />
              </div>

              <div className="md:col-span-3">
                <SelectInput
                  aria-label="Lọc trạng thái chương trình"
                  value={programStatusFilter}
                  onChange={(event) => {
                    setProgramStatusFilter(event.target.value as StatusFilter);
                    setProgramPage(1);
                  }}
                >
                  <option value="all">Mọi trạng thái</option>
                  <option value="active">Đang hoạt động</option>
                  <option value="inactive">Ngừng hoạt động</option>
                </SelectInput>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-[var(--muted-foreground)]">
            <p className="font-semibold tabular-nums">
              {programsPagination
                ? `${programsPagination.total} chương trình`
                : ''}
            </p>
            {hasProgramFilter && (
              <button
                type="button"
                onClick={() => {
                  setProgramSearch('');
                  setDebouncedProgramSearch('');
                  setProgramStatusFilter('all');
                  setProgramPage(1);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-[var(--primary)] transition-colors hover:bg-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Xóa bộ lọc</span>
              </button>
            )}
          </div>

          <DataTable
            columns={programColumns}
            data={programs}
            rowKey={(row) => row.id}
            loading={programsLoading}
            error={programsError}
            onRetry={() => setProgramsReloadTick((t) => t + 1)}
            caption="Danh sách chương trình đào tạo"
            emptyTitle={
              hasProgramFilter
                ? 'Không tìm thấy chương trình phù hợp'
                : 'Chưa có chương trình'
            }
            emptyDescription={
              hasProgramFilter
                ? 'Thử từ khóa khác hoặc đặt lại bộ lọc trạng thái.'
                : canWrite
                  ? 'Tạo chương trình đào tạo trước khi thêm khóa học.'
                  : 'Hiện chưa có chương trình đào tạo nào.'
            }
            emptyAction={
              hasProgramFilter ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setProgramSearch('');
                    setDebouncedProgramSearch('');
                    setProgramStatusFilter('all');
                    setProgramPage(1);
                  }}
                >
                  Xóa bộ lọc
                </Button>
              ) : canWrite ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setView({ kind: 'program-create' })}
                >
                  <Plus className="h-4 w-4" />
                  <span>Thêm chương trình</span>
                </Button>
              ) : undefined
            }
          />

          {programsPagination && programsPagination.totalPages > 1 && (
            <div className="glass-decorative flex items-center justify-between rounded-2xl px-4 py-3 text-sm">
              <span className="font-medium tabular-nums text-[var(--muted-foreground)]">
                Trang {programsPagination.page} / {programsPagination.totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={programsPagination.page <= 1 || programsLoading}
                  onClick={() =>
                    setProgramPage((prev) => Math.max(1, prev - 1))
                  }
                >
                  Trước
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={
                    programsPagination.page >= programsPagination.totalPages ||
                    programsLoading
                  }
                  onClick={() => setProgramPage((prev) => prev + 1)}
                >
                  Sau
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
