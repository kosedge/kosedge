import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import VerifiedPerformanceRecords from "@/components/VerifiedPerformanceRecords";
import shipped from "@/lib/verified-performance-records.json";
import {
  VerifiedPerformanceConfigSchema,
  VerifiedPerformanceRecordSchema,
  isApprovedPerformanceRecord,
  loadShippedApprovedPerformanceRecords,
  loadShippedVerifiedPerformanceConfig,
  selectApprovedRecords,
  type VerifiedPerformanceRecord,
} from "@/lib/verified-performance-records";

const approvedFixture: VerifiedPerformanceRecord = {
  id: "nfl-spread-mae-example",
  sport: "nfl",
  season: 2024,
  market: "spread",
  metric: "mae",
  label: "Example approved MAE",
  value: "pending-stamp",
  n: 1,
  approved: true,
  approvedBy: "Riley Nash",
  approvedAt: "2026-12-31T00:00:00Z",
  independentValidationId: "IV-TEST-ONLY",
  sourceFiles: ["docs/product/MODEL_TRANSPARENCY_CLAIMS_20261231.md"],
};

describe("verified performance records schema", () => {
  it("ships an empty records array at schemaVersion 1", () => {
    const config = loadShippedVerifiedPerformanceConfig();
    expect(config.schemaVersion).toBe(1);
    expect(config.records).toEqual([]);
    expect(shipped.records).toEqual([]);
    expect(loadShippedApprovedPerformanceRecords()).toEqual([]);
  });

  it("parses the shipped JSON through the config schema", () => {
    expect(() => VerifiedPerformanceConfigSchema.parse(shipped)).not.toThrow();
  });

  it("documents that only the Model Validation Lead stamps independentValidationId", () => {
    const src = readFileSync(
      join(__dirname, "../../lib/verified-performance-records.ts"),
      "utf8",
    );
    expect(src).toMatch(/Model Validation Lead/);
    expect(src).toMatch(/owner sign-off/i);
  });

  it("rejects a row missing independent validation", () => {
    const rest: Record<string, unknown> = { ...approvedFixture };
    delete rest.independentValidationId;
    const parsed = VerifiedPerformanceRecordSchema.safeParse(rest);
    expect(parsed.success).toBe(false);
    expect(isApprovedPerformanceRecord(rest)).toBe(false);
  });

  it("rejects a row with approved: false", () => {
    expect(
      isApprovedPerformanceRecord({ ...approvedFixture, approved: false }),
    ).toBe(false);
  });

  it("selectApprovedRecords drops unapproved and malformed rows", () => {
    const selected = selectApprovedRecords([
      approvedFixture,
      { ...approvedFixture, id: "nope", approved: false },
      { label: "orphan" },
      null,
    ]);
    expect(selected).toEqual([approvedFixture]);
  });
});

describe("VerifiedPerformanceRecords", () => {
  it("renders nothing when the shipped config is empty", () => {
    const { container } = render(<VerifiedPerformanceRecords />);
    expect(container).toBeEmptyDOMElement();
    expect(
      container.querySelector("[data-testid='verified-performance-records']"),
    ).toBeNull();
  });

  it("renders nothing when passed an empty list", () => {
    const { container } = render(<VerifiedPerformanceRecords records={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing for unapproved draft rows", () => {
    const { container } = render(
      <VerifiedPerformanceRecords
        records={[
          {
            ...approvedFixture,
            id: "draft",
            approved: false,
            independentValidationId: "",
          },
        ]}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders only schema-valid approved rows", () => {
    const { getByTestId, getByText, queryByText } = render(
      <VerifiedPerformanceRecords
        records={[
          approvedFixture,
          { ...approvedFixture, id: "skip-me", approved: false },
        ]}
      />,
    );
    expect(getByTestId("verified-performance-records")).toBeInTheDocument();
    expect(getByText("Example approved MAE")).toBeInTheDocument();
    expect(getByText("IV-TEST-ONLY")).toBeInTheDocument();
    expect(queryByText("skip-me")).not.toBeInTheDocument();
  });
});
