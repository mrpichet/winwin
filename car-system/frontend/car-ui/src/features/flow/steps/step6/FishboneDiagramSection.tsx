import { useState } from 'react';
import {
  type FishboneBranch,
  type FishboneByGroup,
  type FishboneDiagramState,
} from './step6Storage';

export interface FishboneDiagramSectionProps {
  flowCode: string;
  categories: readonly { groupId: string; name: string }[];
  diagrams: FishboneByGroup;
  canEdit: boolean;
  onChange: (next: FishboneByGroup) => void;
}

const LABEL_W = 204;
const LABEL_H = 38;
const CAUSE_BOX_W = 176;
const CAUSE_BOX_H = 32;
const EFFECT_AREA_W = 250;

function computeAttachXs(count: number, canvasWidth: number): number[] {
  if (count <= 0) return [];
  const leftMin = 290;
  const rightMax = canvasWidth - EFFECT_AREA_W - 45;
  if (count === 1) return [Math.round((leftMin + rightMax) / 2)];
  const step = (rightMax - leftMin) / (count - 1);
  return Array.from({ length: count }, (_, i) => Math.round(leftMin + i * step));
}

/**
 * แผนผังก้างปลา (SVG Ishikawa) แบบ Interactive — 1 แผนผังต่อ 1 หมวดปัญหาที่เลือกในขั้นที่ 5.
 * รองรับการเพิ่ม/ลบ ก้างหลัก (Green Branch Boxes), เพิ่ม/ลบ/แก้สาเหตุย่อย, วงกลมสีแดงเน้นสาเหตุราก, Zoom และสลับมุมมองรายการ.
 */
export function FishboneDiagramSection({
  flowCode,
  categories,
  diagrams,
  canEdit,
  onChange,
}: FishboneDiagramSectionProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
    if (categories.length <= 3) return {};
    return Object.fromEntries(categories.slice(1).map((c) => [c.groupId, true]));
  });
  const [highlightMode, setHighlightMode] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [viewMode, setViewMode] = useState<'diagram' | 'list'>('diagram');
  const [editingCauseId, setEditingCauseId] = useState<string | null>(null);
  const [addBranchByGroup, setAddBranchByGroup] = useState<Record<string, string>>({});

  const updateDiagram = (groupId: string, updater: (d: FishboneDiagramState) => FishboneDiagramState) => {
    const current = diagrams[groupId];
    if (!current) return;
    onChange({ ...diagrams, [groupId]: updater(current) });
  };

  const addMainBranch = (groupId: string) => {
    updateDiagram(groupId, (d) => {
      const topCount = d.branches.filter((b) => b.side === 'top').length;
      const bottomCount = d.branches.filter((b) => b.side === 'bottom').length;
      const side: 'top' | 'bottom' = topCount <= bottomCount ? 'top' : 'bottom';
      const nextNum = d.branches.length + 1;
      const newBranch: FishboneBranch = {
        id: `${groupId}-branch-custom-${String(Date.now())}-${String(nextNum)}`,
        side,
        category: 'METHOD',
        label: `ก้างใหม่ ${String(nextNum)}`,
        causes: [],
      };
      return { ...d, branches: [...d.branches, newBranch] };
    });
  };

  const deleteMainBranch = (groupId: string, branch: FishboneBranch) => {
    if (branch.causes.length > 0) {
      const ok = window.confirm(
        `ลบก้าง "${branch.label}" พร้อมสาเหตุย่อย ${String(branch.causes.length)} รายการหรือไม่?`,
      );
      if (!ok) return;
    }
    updateDiagram(groupId, (d) => ({
      ...d,
      branches: d.branches.filter((b) => b.id !== branch.id),
    }));
  };

  const addSubCause = (groupId: string, branchId: string) => {
    const newId = `${branchId}-c-${String(Date.now())}`;
    updateDiagram(groupId, (d) => ({
      ...d,
      branches: d.branches.map((b) =>
        b.id === branchId
          ? {
              ...b,
              causes: [...b.causes, { id: newId, text: 'ระบุสาเหตุย่อย…', highlighted: false }],
            }
          : b,
      ),
    }));
    setEditingCauseId(newId);
  };

  const updateSubCause = (groupId: string, branchId: string, causeId: string, text: string) => {
    updateDiagram(groupId, (d) => ({
      ...d,
      branches: d.branches.map((b) =>
        b.id === branchId
          ? { ...b, causes: b.causes.map((c) => (c.id === causeId ? { ...c, text } : c)) }
          : b,
      ),
    }));
  };

  const toggleHighlight = (groupId: string, branchId: string, causeId: string) => {
    updateDiagram(groupId, (d) => ({
      ...d,
      branches: d.branches.map((b) =>
        b.id === branchId
          ? {
              ...b,
              causes: b.causes.map((c) => (c.id === causeId ? { ...c, highlighted: !c.highlighted } : c)),
            }
          : b,
      ),
    }));
  };

  const deleteSubCause = (groupId: string, branchId: string, causeId: string) => {
    updateDiagram(groupId, (d) => ({
      ...d,
      branches: d.branches.map((b) =>
        b.id === branchId ? { ...b, causes: b.causes.filter((c) => c.id !== causeId) } : b,
      ),
    }));
    if (editingCauseId === causeId) setEditingCauseId(null);
  };

  const renameBranch = (groupId: string, branchId: string, label: string) => {
    updateDiagram(groupId, (d) => ({
      ...d,
      branches: d.branches.map((b) => (b.id === branchId ? { ...b, label } : b)),
    }));
  };

  const renderSvgBranch = (
    groupId: string,
    branch: FishboneBranch,
    attachX: number,
    spineY: number,
    totalHeight: number,
  ) => {
    const side = branch.side;
    const xEnd = attachX - 118;
    const yBox = side === 'top' ? 18 : totalHeight - 18 - LABEL_H;
    const yBoneStart = side === 'top' ? yBox + LABEL_H : yBox;
    const causeCount = branch.causes.length;

    return (
      <g key={branch.id} data-testid={`fishbone-branch-${branch.id}`}>
        {/* Diagonal Main Bone */}
        <line x1={xEnd} y1={yBoneStart} x2={attachX} y2={spineY} className="fb-svg-bone" />

        {/* Light-green Rounded Branch Label Box */}
        <rect
          x={xEnd - LABEL_W / 2}
          y={yBox}
          width={LABEL_W}
          height={LABEL_H}
          rx={10}
          className="fb-svg-branch-box"
        />
        <foreignObject x={xEnd - LABEL_W / 2 + 6} y={yBox + 4} width={LABEL_W - 12} height={LABEL_H - 8}>
          <div className="fb-fo-branch-head">
            <input
              type="text"
              className="fb-fo-branch-input"
              aria-label={`ชื่อก้าง ${branch.label}`}
              value={branch.label}
              disabled={!canEdit}
              onChange={(e) => {
                renameBranch(groupId, branch.id, e.target.value);
              }}
            />
            {canEdit && (
              <>
                <button
                  type="button"
                  className="fb-fo-add-btn"
                  data-testid={`fishbone-add-${groupId}-${branch.category}`}
                  title={`เพิ่มสาเหตุย่อยในก้าง ${branch.label}`}
                  onClick={() => {
                    addSubCause(groupId, branch.id);
                  }}
                >
                  +
                </button>
                <button
                  type="button"
                  className="fb-fo-branch-del-btn"
                  data-testid={`fishbone-del-branch-${branch.id}`}
                  aria-label={`ลบกก้าง ${branch.label}`}
                  title={`ลบก้าง ${branch.label}`}
                  onClick={() => {
                    deleteMainBranch(groupId, branch);
                  }}
                >
                  ×
                </button>
              </>
            )}
          </div>
        </foreignObject>

        {/* Sub-Cause Horizontal Arrows + Inline Edit + Red Oval Highlight */}
        {branch.causes.map((sub, idx) => {
          const t = (idx + 1) / (causeCount + 1.1);
          const bx = xEnd + t * (attachX - xEnd);
          const by = yBoneStart + t * (spineY - yBoneStart);
          const lineStartX = bx - 186;
          const isEditing = editingCauseId === sub.id;

          return (
            <g
              key={sub.id}
              className="fb-svg-cause-group"
              data-testid={`fishbone-cause-${sub.id}`}
              data-highlighted={sub.highlighted ? 'true' : 'false'}
            >
              <line x1={lineStartX} y1={by} x2={bx - 7} y2={by} className="fb-svg-subline" />
              <polygon
                points={`${String(bx - 1)},${String(by)} ${String(bx - 9)},${String(by - 4)} ${String(bx - 9)},${String(by + 4)}`}
                className="fb-svg-subarrow"
              />

              {sub.highlighted && (
                <ellipse
                  cx={lineStartX + CAUSE_BOX_W / 2}
                  cy={by - 15}
                  rx={CAUSE_BOX_W / 2 + 6}
                  ry={17}
                  className="fb-svg-root-oval"
                  data-testid={`fishbone-oval-${sub.id}`}
                />
              )}

              <foreignObject
                x={lineStartX}
                y={by - CAUSE_BOX_H - 1}
                width={CAUSE_BOX_W + 6}
                height={CAUSE_BOX_H}
              >
                <div
                  className={`fb-fo-cause-wrap${sub.highlighted ? ' is-highlighted' : ''}${highlightMode ? ' is-highlight-mode' : ''}`}
                >
                  {isEditing && canEdit ? (
                    <input
                      type="text"
                      autoFocus
                      className="fb-fo-cause-input"
                      aria-label={`แก้ไขสาเหตุในก้าง ${branch.label}`}
                      value={sub.text}
                      onChange={(e) => {
                        updateSubCause(groupId, branch.id, sub.id, e.target.value);
                      }}
                      onBlur={() => {
                        setEditingCauseId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') setEditingCauseId(null);
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      className="fb-fo-cause-text"
                      title={
                        highlightMode
                          ? 'คลิกเพื่อวงกลม/ยกเลิกวงกลมสาเหตุราก'
                          : 'คลิกเพื่อแก้ไขข้อความสาเหตุ'
                      }
                      onClick={() => {
                        if (!canEdit) return;
                        if (highlightMode) {
                          toggleHighlight(groupId, branch.id, sub.id);
                        } else {
                          setEditingCauseId(sub.id);
                        }
                      }}
                    >
                      {sub.text}
                    </button>
                  )}

                  {canEdit && (
                    <span className="fb-fo-cause-controls">
                      <button
                        type="button"
                        className={`fb-fo-oval-btn${sub.highlighted ? ' active' : ''}`}
                        data-testid={`fishbone-highlight-${sub.id}`}
                        title={sub.highlighted ? 'ยกเลิกวงกลมสาเหตุราก' : 'วงกลมเน้นเป็นสาเหตุราก'}
                        aria-pressed={sub.highlighted}
                        onClick={() => {
                          toggleHighlight(groupId, branch.id, sub.id);
                        }}
                      >
                        ○
                      </button>
                      <button
                        type="button"
                        className="fb-fo-del-btn"
                        data-testid={`fishbone-del-${sub.id}`}
                        title="ลบสาเหตุย่อย"
                        aria-label="ลบสาเหตุย่อย"
                        onClick={() => {
                          deleteSubCause(groupId, branch.id, sub.id);
                        }}
                      >
                        ×
                      </button>
                    </span>
                  )}
                </div>
              </foreignObject>
            </g>
          );
        })}
      </g>
    );
  };

  return (
    <div className="stack" data-testid="fishbone-diagrams-list">
      <div className="fishbone-toolbar" data-testid="fishbone-toolbar">
        <div className="button-row">
          {canEdit && (
            <button
              type="button"
              className={`btn ${highlightMode ? 'btn-danger' : 'btn-secondary'}`}
              data-testid="fishbone-highlight-mode"
              aria-pressed={highlightMode}
              onClick={() => {
                setHighlightMode((prev) => !prev);
              }}
            >
              {highlightMode ? '○ โหมดวงกลมสาเหตุราก: เปิดอยู่' : '○ วงกลมสาเหตุราก'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            data-testid="fishbone-view-toggle"
            onClick={() => {
              setViewMode((prev) => (prev === 'diagram' ? 'list' : 'diagram'));
            }}
          >
            {viewMode === 'diagram' ? 'สลับเป็นมุมมองรายการ' : 'สลับเป็นแผนผังก้างปลา'}
          </button>
        </div>

        {viewMode === 'diagram' && (
          <div className="fishbone-zoom-controls" aria-label="ปรับขนาดแผนผัง" data-testid="fishbone-zoom">
            <button
              type="button"
              className="btn btn-secondary fishbone-zoom-btn"
              data-testid="fishbone-zoom-out"
              disabled={zoom <= 70}
              onClick={() => {
                setZoom((z) => Math.max(70, z - 10));
              }}
            >
              −
            </button>
            <span className="fishbone-zoom-label" data-testid="fishbone-zoom-value">
              {zoom}%
            </span>
            <button
              type="button"
              className="btn btn-secondary fishbone-zoom-btn"
              data-testid="fishbone-zoom-in"
              disabled={zoom >= 130}
              onClick={() => {
                setZoom((z) => Math.min(130, z + 10));
              }}
            >
              +
            </button>
          </div>
        )}
      </div>

      {categories.map((cat, idx) => {
        const diagram = diagrams[cat.groupId];
        if (!diagram) return null;
        const isCollapsed = Boolean(collapsed[cat.groupId]);
        const topBranches = diagram.branches.filter((b) => b.side === 'top');
        const bottomBranches = diagram.branches.filter((b) => b.side === 'bottom');
        const totalCauses = diagram.branches.reduce((sum, b) => sum + b.causes.length, 0);
        const defaultBranchId = diagram.branches[0]?.id ?? '';
        const savedQuick = addBranchByGroup[cat.groupId];
        const quickAddBranchId =
          savedQuick && diagram.branches.some((b) => b.id === savedQuick) ? savedQuick : defaultBranchId;

        const maxCols = Math.max(3, topBranches.length, bottomBranches.length);
        const canvasWidth = Math.max(1160, 340 + maxCols * 275);
        const topXs = computeAttachXs(topBranches.length, canvasWidth);
        const bottomXs = computeAttachXs(bottomBranches.length, canvasWidth);
        const spineEndX = canvasWidth - EFFECT_AREA_W;

        const maxTop = Math.max(3, ...topBranches.map((b) => b.causes.length));
        const maxBottom = Math.max(3, ...bottomBranches.map((b) => b.causes.length));
        const topHeight = Math.max(210, 74 + maxTop * 44);
        const bottomHeight = Math.max(210, 74 + maxBottom * 44);
        const spineY = topHeight + 22;
        const totalHeight = spineY + bottomHeight + 22;

        return (
          <div
            key={cat.groupId}
            className="fishbone-card"
            data-testid={`fishbone-diagram-${cat.groupId}`}
          >
            <div className="fishbone-banner">
              <button
                type="button"
                className="fishbone-banner-toggle"
                aria-expanded={!isCollapsed}
                data-testid={`fishbone-toggle-${cat.groupId}`}
                onClick={() => {
                  setCollapsed((prev) => ({ ...prev, [cat.groupId]: !prev[cat.groupId] }));
                }}
              >
                <span className="fishbone-banner-caret" aria-hidden="true">
                  {isCollapsed ? '▶' : '▼'}
                </span>
                <span className="fishbone-banner-title">
                  {flowCode}: {diagram.categoryName} — แผนผังก้างปลาวิเคราะห์สาเหตุ (Fishbone 6M)
                  {categories.length > 1 ? ` (${String(idx + 1)}/${String(categories.length)})` : ''}
                </span>
              </button>
              <span className="fishbone-banner-count">
                {diagram.branches.length} ก้าง · {totalCauses} สาเหตุ
              </span>
            </div>

            {!isCollapsed && (
              <>
                {canEdit && (
                  <div className="fishbone-quick-bar">
                    <button
                      type="button"
                      className="btn btn-primary"
                      data-testid={`fishbone-add-branch-${cat.groupId}`}
                      onClick={() => {
                        addMainBranch(cat.groupId);
                      }}
                    >
                      + เพิ่มก้าง
                    </button>
                    {diagram.branches.length > 0 && (
                      <>
                        <select
                          className="fishbone-quick-select"
                          aria-label={`เลือกก้างเพื่อเพิ่มสาเหตุใน ${diagram.categoryName}`}
                          value={quickAddBranchId}
                          onChange={(e) => {
                            setAddBranchByGroup((prev) => ({
                              ...prev,
                              [cat.groupId]: e.target.value,
                            }));
                          }}
                        >
                          {diagram.branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          data-testid={`fishbone-quick-add-${cat.groupId}`}
                          onClick={() => {
                            if (quickAddBranchId) addSubCause(cat.groupId, quickAddBranchId);
                          }}
                        >
                          + เพิ่มสาเหตุย่อย
                        </button>
                      </>
                    )}
                  </div>
                )}

                {viewMode === 'diagram' ? (
                  <div className="fishbone-scroll">
                    <div
                      className="fishbone-svg-stage"
                      style={{ width: `${String(Math.round((canvasWidth * zoom) / 100))}px` }}
                    >
                      <svg
                        viewBox={`0 0 ${String(canvasWidth)} ${String(totalHeight)}`}
                        className="fishbone-svg"
                        role="img"
                        aria-label={`แผนผังก้างปลา 6M สำหรับ ${diagram.categoryName}`}
                        data-testid={`fishbone-svg-${cat.groupId}`}
                      >
                        {topBranches.map((branch, colIndex) =>
                          renderSvgBranch(cat.groupId, branch, topXs[colIndex] ?? 320, spineY, totalHeight),
                        )}

                        {bottomBranches.map((branch, colIndex) =>
                          renderSvgBranch(cat.groupId, branch, bottomXs[colIndex] ?? 320, spineY, totalHeight),
                        )}

                        <line x1={32} y1={spineY} x2={spineEndX - 5} y2={spineY} className="fb-svg-spine" />
                        <polygon
                          points={`${String(spineEndX + 6)},${String(spineY)} ${String(spineEndX - 12)},${String(spineY - 9)} ${String(spineEndX - 12)},${String(spineY + 9)}`}
                          className="fb-svg-spine-arrow"
                        />

                        <rect
                          x={spineEndX + 10}
                          y={spineY - 52}
                          width={220}
                          height={104}
                          rx={14}
                          className="fb-svg-effect-box"
                        />
                        <foreignObject x={spineEndX + 20} y={spineY - 44} width={200} height={88}>
                          <div className="fb-fo-effect">
                            <span className="fb-fo-effect-label">Effect / ผลกระทบ / ปัญหา</span>
                            <textarea
                              rows={2}
                              className="fb-fo-effect-input"
                              data-testid={`fishbone-effect-${cat.groupId}`}
                              aria-label={`ปัญหาหลักของแผนผัง ${diagram.categoryName}`}
                              value={diagram.effectText}
                              disabled={!canEdit}
                              onChange={(e) => {
                                updateDiagram(cat.groupId, (d) => ({ ...d, effectText: e.target.value }));
                              }}
                            />
                          </div>
                        </foreignObject>
                      </svg>
                    </div>
                  </div>
                ) : (
                  <div className="fishbone-list-fallback" data-testid={`fishbone-list-${cat.groupId}`}>
                    {diagram.branches.map((branch) => (
                      <div key={branch.id} className="fishbone-list-group">
                        <div className="fishbone-list-group-head">
                          <strong>{branch.label}</strong>
                          <span className="muted">{branch.causes.length} สาเหตุ</span>
                        </div>
                        {branch.causes.length === 0 ? (
                          <p className="muted">ยังไม่มีสาเหตุในก้างนี้</p>
                        ) : (
                          <ul className="fishbone-list-items">
                            {branch.causes.map((sub) => (
                              <li
                                key={sub.id}
                                className={`fishbone-list-row${sub.highlighted ? ' is-highlighted' : ''}`}
                              >
                                <input
                                  type="text"
                                  value={sub.text}
                                  disabled={!canEdit}
                                  onChange={(e) => {
                                    updateSubCause(cat.groupId, branch.id, sub.id, e.target.value);
                                  }}
                                />
                                {canEdit && (
                                  <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => {
                                      toggleHighlight(cat.groupId, branch.id, sub.id);
                                    }}
                                  >
                                    {sub.highlighted ? 'ยกเลิกสาเหตุราก' : 'เน้นสาเหตุราก'}
                                  </button>
                                )}
                                {canEdit && (
                                  <button
                                    type="button"
                                    className="priority-delete-btn"
                                    aria-label="ลบสาเหตุ"
                                    onClick={() => {
                                      deleteSubCause(cat.groupId, branch.id, sub.id);
                                    }}
                                  >
                                    ×
                                  </button>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
