import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useBreadcrumbs } from "../context/BreadcrumbContext";
import { useCompany } from "../context/CompanyContext";
import { OfficeState } from "../office/engine/officeState";
import { OfficeCanvas } from "../office/components/OfficeCanvas";
import { AgentInfoPanel } from "../office/components/AgentInfoPanel";
import { EditorState } from "../office/editor/editorState";
import { defaultZoom } from "../office/toolUtils";
import { generateOfficeLayout } from "../office/layout/orgAutoLayout";
import { useOfficeAgents } from "../hooks/useOfficeAgents";
import { useOfficePersistence } from "../hooks/useOfficePersistence";
import { useNavigate } from "../lib/router";
import { loadAllAssets } from "../office/assetLoader";
import type { CharacterState } from "../office/types";

export function VirtualOffice() {
  const { setBreadcrumbs } = useBreadcrumbs();
  const { selectedCompanyId } = useCompany();
  const navigate = useNavigate();
  const [editMode, setEditMode] = useState(false);
  const [zoom, setZoom] = useState(() => defaultZoom());
  const [editorTick, setEditorTick] = useState(0);
  const panRef = useRef({ x: 0, y: 0 });

  // Agent info panel state
  const [selectedNumId, setSelectedNumId] = useState<number | null>(null);
  const [hoveredNumId, setHoveredNumId] = useState<number | null>(null);

  const officeStateRef = useRef<OfficeState | null>(null);
  const editorStateRef = useRef<EditorState | null>(null);
  if (!officeStateRef.current) {
    officeStateRef.current = new OfficeState();
  }
  if (!editorStateRef.current) {
    editorStateRef.current = new EditorState();
  }

  // Load PNG sprite assets on mount (fire-and-forget)
  useEffect(() => {
    loadAllAssets();
  }, []);

  // Sync Paperclip agents to office characters
  const { orgNodes, isLoading, getAgentByNumericId } = useOfficeAgents({
    officeState: officeStateRef.current,
    enabled: !!selectedCompanyId,
  });

  // Generate auto-layout from org chart
  const autoLayout = useMemo(
    () => (orgNodes.length > 0 ? generateOfficeLayout(orgNodes) : null),
    [orgNodes],
  );

  // Persist/load office layout
  const { layout, save, reset, hasSavedLayout } = useOfficePersistence({
    companyId: selectedCompanyId ?? "",
    autoLayout,
  });

  // Apply loaded layout to the office state
  useEffect(() => {
    if (layout && officeStateRef.current) {
      officeStateRef.current.rebuildFromLayout(layout);
    }
  }, [layout]);

  useEffect(() => {
    setBreadcrumbs([{ label: "Virtual Office" }]);
  }, [setBreadcrumbs]);

  // Poll hovered agent from OfficeState (updated by canvas mouse events)
  useEffect(() => {
    let raf: number;
    const poll = () => {
      const os = officeStateRef.current;
      if (os) {
        setHoveredNumId(os.hoveredAgentId);
      }
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleClick = useCallback((agentId: number) => {
    setSelectedNumId((prev) => (prev === agentId ? null : agentId));
  }, []);

  const handleClosePanel = useCallback(() => {
    setSelectedNumId(null);
  }, []);

  const handleNavigateToAgent = useCallback(
    (agentId: string) => {
      navigate(`/agents/${agentId}`);
    },
    [navigate],
  );

  const handleEditorTileAction = useCallback((_col: number, _row: number) => {
    setEditorTick((t) => t + 1);
  }, []);

  const handleEditorEraseAction = useCallback((_col: number, _row: number) => {
    setEditorTick((t) => t + 1);
  }, []);

  const handleEditorSelectionChange = useCallback(() => {
    setEditorTick((t) => t + 1);
  }, []);

  const handleDeleteSelected = useCallback(() => {
    setEditorTick((t) => t + 1);
  }, []);

  const handleRotateSelected = useCallback(() => {
    setEditorTick((t) => t + 1);
  }, []);

  const handleDragMove = useCallback((_uid: string, _newCol: number, _newRow: number) => {
    setEditorTick((t) => t + 1);
  }, []);

  const toggleEditMode = useCallback(() => {
    setEditMode((prev) => !prev);
  }, []);

  const handleSaveLayout = useCallback(() => {
    if (officeStateRef.current) {
      save(officeStateRef.current.getLayout());
      if (editorStateRef.current) {
        editorStateRef.current.isDirty = false;
      }
    }
  }, [save]);

  const handleResetLayout = useCallback(() => {
    reset();
    setEditorTick((t) => t + 1);
  }, [reset]);

  // Resolve which agent to display in the panel
  const selectedAgent = getAgentByNumericId(selectedNumId);
  const hoveredAgent = getAgentByNumericId(hoveredNumId);
  const displayAgent = selectedAgent ?? hoveredAgent;

  // Get character state for the displayed agent
  let displayCharState: CharacterState | null = null;
  const displayNumId = selectedNumId ?? hoveredNumId;
  if (displayNumId !== null && officeStateRef.current) {
    const ch = officeStateRef.current.characters.get(displayNumId);
    if (ch) displayCharState = ch.state;
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)]">
      {/* Header bar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-border shrink-0">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-semibold text-foreground">Virtual Office</h2>
          {isLoading && (
            <span className="text-xs text-muted-foreground">Loading agents...</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {editMode && (
            <>
              <button
                onClick={handleSaveLayout}
                disabled={!editorStateRef.current?.isDirty}
                className="text-xs px-3 py-1.5 rounded border transition-colors bg-background text-foreground border-border hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Save Layout
              </button>
              {hasSavedLayout && (
                <button
                  onClick={handleResetLayout}
                  className="text-xs px-3 py-1.5 rounded border transition-colors bg-background text-muted-foreground border-border hover:bg-accent"
                >
                  Reset to Auto
                </button>
              )}
            </>
          )}
          <button
            onClick={toggleEditMode}
            className={`text-xs px-3 py-1.5 rounded border transition-colors ${
              editMode
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-muted-foreground border-border hover:bg-accent"
            }`}
          >
            {editMode ? "Editing" : "Edit Layout"}
          </button>
        </div>
      </div>

      {/* Canvas + Info Panel */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Canvas area */}
        <div className="flex-1 min-w-0 overflow-hidden">
          {officeStateRef.current && editorStateRef.current && (
            <OfficeCanvas
              officeState={officeStateRef.current}
              onClick={handleClick}
              isEditMode={editMode}
              editorState={editorStateRef.current}
              onEditorTileAction={handleEditorTileAction}
              onEditorEraseAction={handleEditorEraseAction}
              onEditorSelectionChange={handleEditorSelectionChange}
              onDeleteSelected={handleDeleteSelected}
              onRotateSelected={handleRotateSelected}
              onDragMove={handleDragMove}
              editorTick={editorTick}
              zoom={zoom}
              onZoomChange={setZoom}
              panRef={panRef}
            />
          )}
        </div>

        {/* Agent Info Panel */}
        {!editMode && (
          <AgentInfoPanel
            agent={displayAgent}
            orgNodes={orgNodes}
            characterState={displayCharState}
            onClose={handleClosePanel}
            onNavigate={handleNavigateToAgent}
          />
        )}
      </div>
    </div>
  );
}
