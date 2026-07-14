import { useEffect, useReducer, useRef, useState } from "react";
import { Archive, ArrowLeft, ArrowRight, Check, Clipboard, RotateCcw, ShieldAlert, X } from "lucide-react";
import { BranchStage } from "./components/BranchStage";
import { createEmptyAppState, createEmptyData, decisionReducer, phaseIssues } from "./domain/decisionMachine";
import { createReceipt, receiptToMarkdown } from "./domain/receipt";
import {
  PHASES,
  type Branch,
  type DecisionAction,
  type DecisionAppState,
  type DecisionCase,
  type DecisionReceipt,
  type EvidenceProbe,
  type Phase,
  type SealDraft,
} from "./domain/types";
import { LocalDecisionRepository, type LoadResult } from "./storage/repository";
import { copyToClipboard } from "./platform/clipboard";

const PHASE_COPY: Record<Phase, { number: string; name: string; en: string; title: string; note: string; next: string }> = {
  frame: { number: "01", name: "定义", en: "FRAME", title: "把问题钉在墙上。", note: "先决定你到底在决定什么。", next: "进入分岔" },
  branch: { number: "02", name: "分岔", en: "BRANCH", title: "每条路都要付出代价。", note: "不评分，只写所得、代价与撤回难度。", next: "预演失败" },
  premortem: { number: "03", name: "裂痕", en: "PREMORTEM", title: "假设它已经失败。", note: "从未来回头找最早的裂痕。", next: "设计证据探针" },
  probe: { number: "04", name: "探针", en: "PROBE", title: "别再猜，去碰一下现实。", note: "一项小实验胜过十轮脑内争论。", next: "进入封存" },
  seal: { number: "05", name: "封存", en: "SEAL", title: "做出一个允许改判的决定。", note: "写清代价，也写清什么证据会推翻它。", next: "封存为决策收据" },
};

interface AppProps {
  repository?: LocalDecisionRepository;
  createId?: () => string;
  now?: () => string;
  copyText?: (text: string) => Promise<void>;
}

const initialRuntime = (result: LoadResult): DecisionAppState => ({
  ...createEmptyAppState(),
  data: result.kind === "ok" ? result.data : createEmptyData(),
});

export default function App({
  repository = new LocalDecisionRepository(localStorage),
  createId = () => crypto.randomUUID(),
  now = () => new Date().toISOString(),
  copyText = copyToClipboard,
}: AppProps) {
  const initialLoad = useRef<LoadResult>(repository.load());
  const [recovery, setRecovery] = useState(initialLoad.current.kind === "recovery" ? initialLoad.current : undefined);
  const [saveError, setSaveError] = useState<string>();
  const [state, dispatch] = useReducer(decisionReducer, initialRuntime(initialLoad.current));

  useEffect(() => {
    if (recovery) return;
    try {
      repository.save(state.data);
      setSaveError(undefined);
    } catch {
      setSaveError("无法写入本地存储。本次更改尚未保存；请先不要关闭分岔室，并复制重要内容。");
    }
  }, [recovery, repository, state.data]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || !state.data.activeCase || state.screen !== "studio") return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        dispatch({ type: "advance" });
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        const current = PHASES.indexOf(state.data.activeCase.phase);
        if (current > 0) dispatch({ type: "goToPhase", phase: PHASES[current - 1] });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state.data.activeCase, state.screen]);

  if (recovery) {
    return (
      <RecoveryGate
        result={recovery}
        copyText={copyText}
        onReset={() => {
          repository.reset();
          dispatch({ type: "replaceData", data: createEmptyData() });
          setRecovery(undefined);
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      <AppHeader state={state} dispatch={dispatch} />
      {(saveError || state.issue) && (
        <div className="issue-ribbon" role="alert">
          <span>{saveError ?? state.issue}</span>
          {!saveError && <button type="button" aria-label="关闭提示" onClick={() => dispatch({ type: "clearIssue" })}><X size={15} /></button>}
        </div>
      )}
      {state.screen === "cabinet" ? (
        <Cabinet receipts={state.data.receipts} dispatch={dispatch} />
      ) : state.screen === "receipt" ? (
        <ReceiptView
          receipt={state.data.receipts.find((receipt) => receipt.id === state.selectedReceiptId)}
          dispatch={dispatch}
          copyText={copyText}
        />
      ) : state.data.activeCase ? (
        <DecisionStudio
          decision={state.data.activeCase}
          dispatch={dispatch}
          createId={createId}
          now={now}
        />
      ) : (
        <Landing
          receiptCount={state.data.receipts.length}
          onStart={() => dispatch({ type: "start", id: createId(), now: now() })}
          onCabinet={() => dispatch({ type: "openCabinet" })}
        />
      )}
    </div>
  );
}

function AppHeader({ state, dispatch }: { state: DecisionAppState; dispatch: React.Dispatch<DecisionAction> }) {
  const active = state.data.activeCase;
  return (
    <header className="app-header">
      <button className="wordmark" type="button" onClick={() => dispatch({ type: "openStudio" })} aria-label="返回分岔室">
        <span className="wordmark-symbol" aria-hidden="true"><i /><i /><i /></span>
        <span><strong>分岔室</strong><small>FORK / DECISION INSTRUMENT</small></span>
      </button>
      {active ? <PhaseRail decision={active} dispatch={dispatch} /> : <span className="header-principle">NO SCORE · NO ORACLE · ONLY EVIDENCE</span>}
      <button className="cabinet-button" type="button" onClick={() => dispatch({ type: "openCabinet" })}>
        <Archive size={16} /><span>封存柜</span><b>{String(state.data.receipts.length).padStart(2, "0")}</b>
      </button>
    </header>
  );
}

function PhaseRail({ decision, dispatch }: { decision: DecisionCase; dispatch: React.Dispatch<DecisionAction> }) {
  return (
    <nav className="phase-rail" aria-label="决策阶段">
      {PHASES.map((phase, index) => {
        const unlocked = index <= decision.unlockedPhaseIndex;
        return (
          <button
            type="button"
            key={phase}
            disabled={!unlocked}
            aria-current={decision.phase === phase ? "step" : undefined}
            onClick={() => dispatch({ type: "goToPhase", phase })}
          >
            <span>{PHASE_COPY[phase].number}</span><em>{PHASE_COPY[phase].name}</em>
          </button>
        );
      })}
    </nav>
  );
}

function Landing({ receiptCount, onStart, onCabinet }: { receiptCount: number; onStart: () => void; onCabinet: () => void }) {
  return (
    <main className="landing">
      <div className="landing-glow" aria-hidden="true" />
      <section className="landing-copy">
        <p className="eyebrow">A ROOM FOR IRREVERSIBLE QUESTIONS</p>
        <h1>把决定放到<span className="landing-title-lock">光下。</span></h1>
        <p className="landing-lead">不替你选择，只让每条路的代价显形。</p>
        <div className="landing-actions">
          <button className="primary-action" type="button" onClick={onStart}>进入分岔室 <ArrowRight size={18} /></button>
          {receiptCount > 0 && <button className="text-action" type="button" onClick={onCabinet}>查看 {receiptCount} 张旧收据</button>}
        </div>
      </section>
      <BranchStage ambient />
      <aside className="landing-manifesto">
        <span>01 / 不是投票</span><p>没有分数能替你承担代价。</p>
        <span>02 / 不是预言</span><p>把最大的不确定性变成一次小实验。</p>
        <span>03 / 不是承诺绑架</span><p>提前写下什么新证据会让你改判。</p>
      </aside>
      <footer className="landing-footer"><span>LOCAL ONLY</span><span>ONE DECISION AT A TIME</span><span>ESCAPE THE FALSE PRECISION</span></footer>
    </main>
  );
}

function DecisionStudio({
  decision,
  dispatch,
  createId,
  now,
}: {
  decision: DecisionCase;
  dispatch: React.Dispatch<DecisionAction>;
  createId: () => string;
  now: () => string;
}) {
  const copy = PHASE_COPY[decision.phase];
  return (
    <main className={`decision-studio phase-${decision.phase}`}>
      <section className="studio-heading">
        <p className="eyebrow"><span>{copy.number}</span> {copy.en}</p>
        <h1>{copy.title}</h1>
        <p>{copy.note}</p>
      </section>
      <BranchStage phase={decision.phase} branches={decision.branches} question={decision.question} />
      <section className="studio-workspace">
        {decision.phase === "frame" && <FrameForm decision={decision} dispatch={dispatch} now={now} />}
        {decision.phase === "branch" && <BranchForm decision={decision} dispatch={dispatch} createId={createId} now={now} />}
        {decision.phase === "premortem" && <PremortemForm decision={decision} dispatch={dispatch} now={now} />}
        {decision.phase === "probe" && <ProbeForm decision={decision} dispatch={dispatch} now={now} />}
        {decision.phase === "seal" && <SealForm decision={decision} dispatch={dispatch} createId={createId} now={now} />}
      </section>
      <StudioFooter decision={decision} dispatch={dispatch} />
    </main>
  );
}

const updateConstraint = (decision: DecisionCase, index: number, value: string) => {
  const constraints = Array.from({ length: 3 }, (_, position) => decision.constraints[position] ?? "");
  constraints[index] = value;
  return constraints;
};

function FrameForm({ decision, dispatch, now }: { decision: DecisionCase; dispatch: React.Dispatch<DecisionAction>; now: () => string }) {
  return (
    <div className="form-grid frame-grid">
      <label className="field field-wide"><span>我现在必须决定什么？</span><textarea autoFocus value={decision.question} onChange={(event) => dispatch({ type: "updateFrame", patch: { question: event.target.value }, now: now() })} placeholder="用一个问号结束。不要把执行计划伪装成决定。" /></label>
      <label className="field"><span>为什么必须现在处理？</span><textarea value={decision.whyNow} onChange={(event) => dispatch({ type: "updateFrame", patch: { whyNow: event.target.value }, now: now() })} placeholder="发生了什么，让继续拖延也开始付出代价？" /></label>
      <label className="field field-date"><span>最晚决定日期</span><input type="date" value={decision.deadline ?? ""} onChange={(event) => dispatch({ type: "updateFrame", patch: { deadline: event.target.value }, now: now() })} /></label>
      <fieldset className="constraint-fieldset"><legend>不可牺牲条件 <small>1–3 条</small></legend>
        {[0, 1, 2].map((index) => <label key={index}><span>{String(index + 1).padStart(2, "0")}</span><input aria-label={`不可牺牲条件 ${index + 1}`} value={decision.constraints[index] ?? ""} onChange={(event) => dispatch({ type: "updateFrame", patch: { constraints: updateConstraint(decision, index, event.target.value) }, now: now() })} placeholder={index === 0 ? "例如：不能用健康换速度" : "可留空"} /></label>)}
      </fieldset>
    </div>
  );
}

function BranchForm({ decision, dispatch, createId, now }: { decision: DecisionCase; dispatch: React.Dispatch<DecisionAction>; createId: () => string; now: () => string }) {
  const [title, setTitle] = useState("");
  const add = () => {
    if (!title.trim()) return;
    dispatch({ type: "addBranch", id: createId(), title: title.trim(), now: now() });
    setTitle("");
  };
  return (
    <div className="branch-workspace">
      <div className="branch-add"><label><span>新路径名称</span><input value={title} onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} placeholder="例如：接受这份工作" /></label><button type="button" onClick={add} disabled={!title.trim() || decision.branches.length >= 4}>加入分岔</button><small>{decision.branches.length} / 4</small></div>
      <div className={`branch-columns branch-count-${Math.max(decision.branches.length, 1)}`}>
        {decision.branches.map((branch, index) => <BranchEditor key={branch.id} branch={branch} index={index} dispatch={dispatch} now={now} />)}
        {decision.branches.length === 0 && <div className="empty-instruction"><strong>先写下两条真正不同的路。</strong><p>“做得更努力”和“再等等”通常不是路径，只是拖延的别名。</p></div>}
      </div>
    </div>
  );
}

function BranchEditor({ branch, index, dispatch, now }: { branch: Branch; index: number; dispatch: React.Dispatch<DecisionAction>; now: () => string }) {
  const update = (patch: Partial<Branch>) => dispatch({ type: "updateBranch", id: branch.id, patch, now: now() });
  return (
    <article className="branch-editor">
      <div className="branch-index">PATH {String(index + 1).padStart(2, "0")}</div>
      <label className="field"><span>路径 {index + 1} 名称</span><input value={branch.title} onChange={(event) => update({ title: event.target.value })} /></label>
      <label className="field"><span>路径 {index + 1} 会给我什么</span><textarea value={branch.gain} onChange={(event) => update({ gain: event.target.value })} placeholder="真正得到的，不是宣传语" /></label>
      <label className="field"><span>路径 {index + 1} 要我支付什么</span><textarea value={branch.cost} onChange={(event) => update({ cost: event.target.value })} placeholder="时间、机会、身份或关系" /></label>
      <label className="field"><span>路径 {index + 1} 可逆性</span><select value={branch.reversibility} onChange={(event) => update({ reversibility: event.target.value as Branch["reversibility"] })}><option value="">选择撤回难度</option><option value="easy">容易撤回</option><option value="costly">撤回昂贵</option><option value="one-way">单向门</option></select></label>
      <button className="remove-path" type="button" onClick={() => dispatch({ type: "removeBranch", id: branch.id, now: now() })}>移除这条路径</button>
    </article>
  );
}

function PremortemForm({ decision, dispatch, now }: { decision: DecisionCase; dispatch: React.Dispatch<DecisionAction>; now: () => string }) {
  return (
    <div className="premortem-list">
      {decision.branches.map((branch, index) => (
        <article className="fracture-panel" key={branch.id}>
          <header><span>{String(index + 1).padStart(2, "0")}</span><h2>{branch.title}</h2><em>90 DAYS LATER</em></header>
          <label className="field"><span className="sr-only">路径 {index + 1}：90 天后为什么失败？</span><textarea aria-label={`路径 ${index + 1}：90 天后为什么失败？`} value={branch.failureStory} onChange={(event) => dispatch({ type: "updateBranch", id: branch.id, patch: { failureStory: event.target.value }, now: now() })} placeholder="它失败了。最可能不是因为运气，而是因为什么？" /></label>
          <label className="field signal-field"><span>路径 {index + 1}：最早预警信号</span><input value={branch.earlySignal} onChange={(event) => dispatch({ type: "updateBranch", id: branch.id, patch: { earlySignal: event.target.value }, now: now() })} placeholder="在彻底失败前，最先会看见什么？" /></label>
        </article>
      ))}
    </div>
  );
}

function ProbeForm({ decision, dispatch, now }: { decision: DecisionCase; dispatch: React.Dispatch<DecisionAction>; now: () => string }) {
  const probe = decision.probe ?? ({ method: "action", status: "planned" } as EvidenceProbe);
  const update = (patch: Partial<EvidenceProbe>) => dispatch({ type: "updateProbe", patch, now: now() });
  return (
    <div className="probe-layout">
      <section className="probe-core">
        <label className="field field-wide"><span>当前最大的不确定假设</span><textarea value={probe.assumption ?? ""} onChange={(event) => update({ assumption: event.target.value })} placeholder="不是担忧。写成一句可能被现实证明为错的话。" /></label>
        <div className="probe-method" role="group" aria-label="探针方法"><button type="button" className={probe.method === "action" ? "active" : ""} onClick={() => update({ method: "action" })}>行动实验</button><button type="button" className={probe.method === "observation" ? "active" : ""} onClick={() => update({ method: "observation" })}>观察 / 访谈</button></div>
        <label className="field field-wide"><span>最小行动或观察</span><textarea value={probe.action ?? ""} onChange={(event) => update({ action: event.target.value })} placeholder="14 天内能完成，并且真的会改变你的判断。" /></label>
        <div className="binary-evidence"><label className="field evidence-support"><span>什么结果支持它</span><textarea value={probe.supportsIf ?? ""} onChange={(event) => update({ supportsIf: event.target.value })} /></label><label className="field evidence-reject"><span>什么结果反驳它</span><textarea value={probe.rejectsIf ?? ""} onChange={(event) => update({ rejectsIf: event.target.value })} /></label></div>
        <div className="binary-evidence"><label className="field"><span>时间或金钱上限</span><input value={probe.budget ?? ""} onChange={(event) => update({ budget: event.target.value })} placeholder="例如：7 天，500 元" /></label><label className="field"><span>停止条件</span><input value={probe.stopCondition ?? ""} onChange={(event) => update({ stopCondition: event.target.value })} placeholder="碰到什么立刻停止" /></label></div>
      </section>
      <aside className={`probe-console status-${probe.status ?? "planned"}`}>
        <p className="eyebrow">PROBE STATUS</p><strong>{probe.status === "recorded" ? "已记录" : probe.status === "running" ? "进行中" : "等待启动"}</strong>
        {probe.status === "planned" && <><p>启动前，支持与反驳条件都必须存在。否则你会在结果出现后偷偷改规则。</p><button type="button" onClick={() => dispatch({ type: "setProbeStatus", status: "running", now: now() })}>开始探针</button></>}
        {probe.status !== "planned" && <><label className="field"><span>探针真实结果</span><textarea value={probe.result ?? ""} onChange={(event) => update({ result: event.target.value })} placeholder="只记发生了什么，不替结果辩护。" /></label><label className="field"><span>证据让判断如何移动</span><select value={probe.shift ?? ""} onChange={(event) => update({ shift: event.target.value as EvidenceProbe["shift"] })}><option value="">选择判断移动</option><option value="toward">更靠近这个假设</option><option value="away">远离这个假设</option><option value="unchanged">没有改变判断</option></select></label><button type="button" disabled={!probe.result?.trim() || !probe.shift} onClick={() => dispatch({ type: "recordProbe", result: probe.result ?? "", shift: probe.shift!, now: now() })}>{probe.status === "recorded" ? "更新记录" : "记录结果"}</button></>}
      </aside>
    </div>
  );
}

function SealForm({ decision, dispatch, createId, now }: { decision: DecisionCase; dispatch: React.Dispatch<DecisionAction>; createId: () => string; now: () => string }) {
  const [draft, setDraft] = useState<SealDraft>({ outcome: "commit", chosenBranchId: undefined, rationale: "", acceptedCost: "", changeTrigger: "", reviewAt: "" });
  const [error, setError] = useState<string>();
  const patch = (value: Partial<SealDraft>) => setDraft((current) => ({ ...current, ...value }));
  const seal = () => {
    try {
      const receipt = createReceipt(decision, draft, createId(), now());
      dispatch({ type: "seal", receipt });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法封存这张收据。 ");
    }
  };
  return (
    <div className="seal-layout">
      <section className="outcome-selector">
        <p className="eyebrow">HONEST OUTCOME</p>
        <label><input aria-label="选择一条路径" type="radio" name="outcome" checked={draft.outcome === "commit"} onChange={() => patch({ outcome: "commit" })} /> <span><strong>选择一条路径</strong><small>我愿意承担它的代价</small></span></label>
        <label><input aria-label="暂缓决定" type="radio" name="outcome" checked={draft.outcome === "defer"} onChange={() => patch({ outcome: "defer", chosenBranchId: undefined })} /> <span><strong>暂缓决定</strong><small>明确缺少什么证据</small></span></label>
        <label><input aria-label="全部拒绝" type="radio" name="outcome" checked={draft.outcome === "reject-all"} onChange={() => patch({ outcome: "reject-all", chosenBranchId: undefined })} /> <span><strong>全部拒绝</strong><small>问题本身需要重写</small></span></label>
      </section>
      <section className="seal-fields">
        {draft.outcome === "commit" && <label className="field"><span>最终选择</span><select value={draft.chosenBranchId ?? ""} onChange={(event) => patch({ chosenBranchId: event.target.value })}><option value="">选择要承担的路径</option>{decision.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.title}</option>)}</select></label>}
        <label className="field"><span>为什么现在这样决定</span><textarea value={draft.rationale} onChange={(event) => patch({ rationale: event.target.value })} /></label>
        <label className="field"><span>主动接受的代价</span><textarea value={draft.acceptedCost} onChange={(event) => patch({ acceptedCost: event.target.value })} /></label>
        <label className="field"><span>什么新证据会让我改判</span><textarea value={draft.changeTrigger} onChange={(event) => patch({ changeTrigger: event.target.value })} /></label>
        <label className="field field-date"><span>复查日期</span><input type="date" value={draft.reviewAt ?? ""} onChange={(event) => patch({ reviewAt: event.target.value })} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="seal-button" type="button" onClick={seal}><span>封存为决策收据</span><Check size={18} /></button>
      </section>
    </div>
  );
}

function StudioFooter({ decision, dispatch }: { decision: DecisionCase; dispatch: React.Dispatch<DecisionAction> }) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const index = PHASES.indexOf(decision.phase);
  const issues = phaseIssues(decision);

  useEffect(() => {
    if (!confirmDiscard) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setConfirmDiscard(false);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [confirmDiscard]);

  if (decision.phase === "seal") return <footer className="studio-footer"><button type="button" className="back-action" onClick={() => dispatch({ type: "goToPhase", phase: "probe" })}><ArrowLeft size={16} /> 返回探针</button><p>封存后不可原地修改，只能用新证据开启下一版。</p></footer>;
  return (
    <>
      <footer className="studio-footer">
        {index === 0 ? (
          <button type="button" className="discard-action" onClick={() => setConfirmDiscard(true)}>放弃这个决定</button>
        ) : (
          <button type="button" className="back-action" onClick={() => dispatch({ type: "goToPhase", phase: PHASES[index - 1] })}><ArrowLeft size={16} /> 上一步</button>
        )}
        <div><span>{issues.length ? issues[0] : "这一阶段已经足够诚实。"}</span><small>ALT + ← / →</small></div>
        <button type="button" className="primary-action" onClick={() => dispatch({ type: "advance" })}>{PHASE_COPY[decision.phase].next} <ArrowRight size={17} /></button>
      </footer>
      {confirmDiscard && (
        <div className="confirm-backdrop" onMouseDown={(event) => { if (event.currentTarget === event.target) setConfirmDiscard(false); }}>
          <section className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="discard-dialog-title">
            <p className="eyebrow">IRREVERSIBLE ACTION</p>
            <h2 id="discard-dialog-title">放弃这个决定？</h2>
            <p>所有尚未封存的内容都会被移除，且无法恢复。</p>
            <div>
              <button type="button" className="back-action" autoFocus onClick={() => setConfirmDiscard(false)}>继续保留</button>
              <button type="button" className="danger-action" onClick={() => dispatch({ type: "discardActive" })}>确认放弃</button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function Cabinet({ receipts, dispatch }: { receipts: DecisionReceipt[]; dispatch: React.Dispatch<DecisionAction> }) {
  return (
    <main className="cabinet-view">
      <header><p className="eyebrow">SEALED DECISIONS / READ ONLY</p><h1>封存柜</h1><p>这里只保留当时的判断。没有评分、标签或胜率统计。</p></header>
      <div className="cabinet-rule" />
      {receipts.length === 0 ? <section className="cabinet-empty"><Archive size={28} /><h2>还没有收据。</h2><p>先完成一次从分岔到证据的旅程。</p><button type="button" onClick={() => dispatch({ type: "openStudio" })}>返回房间</button></section> : <ol className="receipt-list">{receipts.map((receipt, index) => <li key={receipt.id}><button type="button" onClick={() => dispatch({ type: "openReceipt", id: receipt.id })}><span>{String(receipts.length - index).padStart(3, "0")}</span><div><small>{receipt.sealedAt.slice(0, 10)} · {receipt.outcome.toUpperCase()}</small><h2>{receipt.question}</h2><p>{receipt.outcome === "commit" ? `选择：${receipt.chosenBranchTitle}` : receipt.outcome === "defer" ? "暂缓，等待明确证据" : "拒绝全部路径"}</p></div><ArrowRight size={20} /></button></li>)}</ol>}
    </main>
  );
}

function ReceiptView({ receipt, dispatch, copyText }: { receipt?: DecisionReceipt; dispatch: React.Dispatch<DecisionAction>; copyText: (text: string) => Promise<void> }) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");
  if (!receipt) return <main className="missing-receipt"><h1>这张收据不存在。</h1><button type="button" onClick={() => dispatch({ type: "openCabinet" })}>返回封存柜</button></main>;
  const outcome = receipt.outcome === "commit" ? receipt.chosenBranchTitle : receipt.outcome === "defer" ? "暂缓决定" : "全部拒绝";
  const copyReceipt = async () => {
    setCopyStatus("idle");
    try {
      await copyText(receiptToMarkdown(receipt));
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
  };
  return (
    <main className="receipt-view">
      <aside className="receipt-spine"><span>SEALED</span><strong>{receipt.sealedAt.slice(0, 10).replaceAll("-", " / ")}</strong><em>IMMUTABLE RECEIPT</em></aside>
      <article className="receipt-paper">
        <header><p className="eyebrow">DECISION RECEIPT / {receipt.id.slice(0, 8)}</p><h1>{receipt.question}</h1><p className="receipt-outcome">{outcome}</p><small>这张收据已经封存，不能原地修改。</small></header>
        <section><h2>为什么是现在</h2><p>{receipt.whyNow}</p></section>
        <section className="receipt-columns"><div><h2>决定理由</h2><p>{receipt.rationale}</p></div><div><h2>主动接受的代价</h2><p>{receipt.acceptedCost}</p></div></section>
        <section className="change-trigger"><h2>改判条款</h2><p>{receipt.changeTrigger}</p>{receipt.reviewAt && <small>复查日 · {receipt.reviewAt}</small>}</section>
        <section><h2>证据探针</h2><p>{receipt.probe.assumption}</p><blockquote>{receipt.probe.result}</blockquote></section>
        <footer>
          <button type="button" className="back-action" onClick={() => dispatch({ type: "openCabinet" })}><ArrowLeft size={16} /> 封存柜</button>
          <div className="copy-cluster">
            {copyStatus === "error" && <p className="copy-feedback" role="alert">复制失败，请重试。</p>}
            <button type="button" className="primary-action" onClick={copyReceipt}>{copyStatus === "copied" ? "已复制" : copyStatus === "error" ? "复制失败" : "复制 Markdown"} <Clipboard size={16} /></button>
          </div>
        </footer>
      </article>
    </main>
  );
}

function RecoveryGate({ result, onReset, copyText }: { result: Extract<LoadResult, { kind: "recovery" }>; onReset: () => void; copyText: (text: string) => Promise<void> }) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");
  const copyRaw = async () => {
    setCopyStatus("idle");
    try {
      await copyText(result.raw);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
  };
  return (
    <main className="recovery-gate">
      <div className="recovery-mark"><ShieldAlert size={34} /></div><p className="eyebrow">LOCAL DATA RECOVERY</p><h1>数据没有消失，但需要你决定怎么处理。</h1><p>{result.reason}</p>
      <textarea aria-label="原始恢复数据" readOnly value={result.raw} />
      <div><button className="primary-action" type="button" onClick={copyRaw}>{copyStatus === "copied" ? "已复制" : copyStatus === "error" ? "复制失败" : "复制原始数据"} <Clipboard size={16} /></button><button className="danger-action" type="button" onClick={onReset}><RotateCcw size={16} /> 重置分岔室</button></div>
      {copyStatus === "error" && <p className="copy-feedback" role="alert">未复制，请在上方文本框中按 Ctrl+C 手动保存原始数据。</p>}
      <small>重置只移除分岔室自己的本地键，不触碰其他应用数据。</small>
    </main>
  );
}
