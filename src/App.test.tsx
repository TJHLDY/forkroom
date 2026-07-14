import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { LocalDecisionRepository, STORAGE_KEY } from "./storage/repository";

const ids = ["case-1", "branch-a", "branch-b", "receipt-1"];
const createId = () => ids.shift() ?? "fallback-id";
const now = () => "2026-07-13T12:00:00.000Z";

describe("Forkroom application", () => {
  beforeEach(() => {
    localStorage.clear();
    ids.splice(0, ids.length, "case-1", "branch-a", "branch-b", "receipt-1");
  });

  it("opens as a decision instrument rather than another workbench", () => {
    render(<App repository={new LocalDecisionRepository(localStorage)} createId={createId} now={now} />);

    expect(screen.getByRole("heading", { name: "把决定放到光下。" })).toBeVisible();
    expect(screen.getByText("不替你选择，只让每条路的代价显形。")).toBeVisible();
    expect(screen.queryByText(/DawnDesk|项目|知识库/)).not.toBeInTheDocument();
  });

  it("starts one case and autosaves frame edits", async () => {
    const user = userEvent.setup();
    render(<App repository={new LocalDecisionRepository(localStorage)} createId={createId} now={now} />);

    await user.click(screen.getByRole("button", { name: "进入分岔室" }));
    await user.type(screen.getByLabelText("我现在必须决定什么？"), "接受远程实习，还是继续个人产品？");
    await user.type(screen.getByLabelText("为什么必须现在处理？"), "周五前必须答复。 ");
    await user.type(screen.getByLabelText("不可牺牲条件 1"), "毕业项目不能停");

    await waitFor(() => {
      const raw = localStorage.getItem(STORAGE_KEY);
      expect(raw).toContain("接受远程实习");
      expect(raw).toContain("毕业项目不能停");
    });
  });

  it("keeps the current work visible and warns when local persistence fails", async () => {
    const user = userEvent.setup();
    const failingStorage = {
      length: 0,
      clear: vi.fn(),
      getItem: vi.fn(() => null),
      key: vi.fn(() => null),
      removeItem: vi.fn(),
      setItem: vi.fn(() => { throw new Error("quota exceeded"); }),
    } as unknown as Storage;

    render(<App repository={new LocalDecisionRepository(failingStorage)} createId={createId} now={now} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("本次更改尚未保存");
    await user.click(screen.getByRole("button", { name: "进入分岔室" }));
    await user.type(screen.getByLabelText("我现在必须决定什么？"), "这段内容只能暂时留在当前窗口");

    expect(screen.getByDisplayValue("这段内容只能暂时留在当前窗口")).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent("请先不要关闭分岔室，并复制重要内容");
  });

  it("requires an explicit confirmation before abandoning the active decision", async () => {
    const user = userEvent.setup();
    render(<App repository={new LocalDecisionRepository(localStorage)} createId={createId} now={now} />);

    await user.click(screen.getByRole("button", { name: "进入分岔室" }));
    await user.type(screen.getByLabelText("我现在必须决定什么？"), "要不要接受这份工作？");

    await user.click(screen.getByRole("button", { name: "放弃这个决定" }));
    expect(screen.getByRole("dialog", { name: "放弃这个决定？" })).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.getByDisplayValue("要不要接受这份工作？")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "放弃这个决定" }));
    await user.click(screen.getByRole("button", { name: "确认放弃" }));
    expect(screen.getByRole("heading", { name: "把决定放到光下。" })).toBeVisible();
  });

  it("keeps corrupt data recoverable instead of white-screening or deleting it", async () => {
    const user = userEvent.setup();
    const copyText = vi.fn().mockResolvedValue(undefined);
    localStorage.setItem(STORAGE_KEY, "{broken");
    localStorage.setItem("other-app", "keep");

    render(
      <App
        repository={new LocalDecisionRepository(localStorage)}
        createId={createId}
        now={now}
        copyText={copyText}
      />,
    );

    expect(screen.getByRole("heading", { name: "数据没有消失，但需要你决定怎么处理。" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "复制原始数据" }));
    expect(copyText).toHaveBeenCalledWith("{broken");
    await user.click(screen.getByRole("button", { name: "重置分岔室" }));

    expect(screen.getByRole("heading", { name: "把决定放到光下。" })).toBeVisible();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ schemaVersion: 1, receipts: [] });
    expect(localStorage.getItem("other-app")).toBe("keep");
  });

  it("keeps recovery data selectable and explains a clipboard failure", async () => {
    const user = userEvent.setup();
    const copyText = vi.fn().mockRejectedValue(new Error("clipboard denied"));
    localStorage.setItem(STORAGE_KEY, "{broken");

    render(<App repository={new LocalDecisionRepository(localStorage)} copyText={copyText} />);
    await user.click(screen.getByRole("button", { name: "复制原始数据" }));

    expect(screen.getByRole("alert")).toHaveTextContent("未复制，请在上方文本框中按 Ctrl+C");
    expect(screen.getByLabelText("原始恢复数据")).toHaveValue("{broken");
  });

  it("completes the full evidence path and produces an immutable receipt", async () => {
    const user = userEvent.setup();
    const copyText = vi.fn().mockRejectedValueOnce(new Error("clipboard denied")).mockResolvedValueOnce(undefined);
    render(
      <App
        repository={new LocalDecisionRepository(localStorage)}
        createId={createId}
        now={now}
        copyText={copyText}
      />,
    );

    await user.click(screen.getByRole("button", { name: "进入分岔室" }));
    await user.type(screen.getByLabelText("我现在必须决定什么？"), "接受实习还是继续产品？");
    await user.type(screen.getByLabelText("为什么必须现在处理？"), "本周必须答复");
    await user.type(screen.getByLabelText("不可牺牲条件 1"), "毕业项目不断档");
    await user.click(screen.getByRole("button", { name: "进入分岔" }));

    await user.type(screen.getByLabelText("新路径名称"), "接受实习");
    await user.click(screen.getByRole("button", { name: "加入分岔" }));
    await user.type(screen.getByLabelText("新路径名称"), "继续产品");
    await user.click(screen.getByRole("button", { name: "加入分岔" }));

    expect(document.querySelector(".branch-columns")).toHaveClass("branch-count-2");

    await user.type(screen.getByLabelText("路径 1 会给我什么"), "真实经验");
    await user.type(screen.getByLabelText("路径 1 要我支付什么"), "产品变慢");
    await user.selectOptions(screen.getByLabelText("路径 1 可逆性"), "costly");
    await user.type(screen.getByLabelText("路径 2 会给我什么"), "完整作品");
    await user.type(screen.getByLabelText("路径 2 要我支付什么"), "错过机会");
    await user.selectOptions(screen.getByLabelText("路径 2 可逆性"), "easy");
    await user.click(screen.getByRole("button", { name: "预演失败" }));

    await user.type(screen.getByLabelText("路径 1：90 天后为什么失败？"), "精力透支");
    await user.type(screen.getByLabelText("路径 1：最早预警信号"), "没有深度工作");
    await user.type(screen.getByLabelText("路径 2：90 天后为什么失败？"), "闭门造车");
    await user.type(screen.getByLabelText("路径 2：最早预警信号"), "没有访谈");
    await user.click(screen.getByRole("button", { name: "设计证据探针" }));

    await user.type(screen.getByLabelText("当前最大的不确定假设"), "实习会吞掉深度工作");
    await user.type(screen.getByLabelText("最小行动或观察"), "模拟一周实习作息");
    await user.type(screen.getByLabelText("什么结果支持它"), "完成两次工作块");
    await user.type(screen.getByLabelText("什么结果反驳它"), "取消两次工作块");
    await user.type(screen.getByLabelText("时间或金钱上限"), "7 天，0 元");
    await user.type(screen.getByLabelText("停止条件"), "睡眠低于 6 小时");
    await user.click(screen.getByRole("button", { name: "开始探针" }));
    await user.type(screen.getByLabelText("探针真实结果"), "完成了两次工作块");
    await user.selectOptions(screen.getByLabelText("证据让判断如何移动"), "toward");
    await user.click(screen.getByRole("button", { name: "记录结果" }));
    await user.click(screen.getByRole("button", { name: "进入封存" }));

    await user.click(screen.getByLabelText("选择一条路径"));
    await user.selectOptions(screen.getByLabelText("最终选择"), "branch-a");
    await user.type(screen.getByLabelText("为什么现在这样决定"), "探针证明节奏可承受");
    await user.type(screen.getByLabelText("主动接受的代价"), "产品速度会降低");
    await user.type(screen.getByLabelText("什么新证据会让我改判"), "连续两周失去深度工作");
    await user.click(screen.getByRole("button", { name: "封存为决策收据" }));

    expect(screen.getByRole("heading", { name: "接受实习还是继续产品？" })).toBeVisible();
    expect(screen.getByText("接受实习", { selector: ".receipt-outcome" })).toBeVisible();
    expect(screen.getByText("这张收据已经封存，不能原地修改。")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "复制 Markdown" }));
    expect(copyText).toHaveBeenCalledWith(expect.stringContaining("# 决策收据：接受实习还是继续产品？"));
    expect(screen.getByRole("alert")).toHaveTextContent("复制失败，请重试");
    await user.click(screen.getByRole("button", { name: "复制失败" }));
    expect(screen.getByRole("button", { name: "已复制" })).toBeVisible();

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.activeCase).toBeUndefined();
    expect(stored.receipts).toHaveLength(1);
  }, 30_000);
});
