import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import Leaderboard from "../Leaderboard";
import { SettingsProvider } from "../context/SettingsContext.jsx";
import { loungeApi } from "../api/loungeApi";
import { CURRENT_SEASON } from "../config/seasons";

vi.mock("../api/loungeApi", async (importOriginal) => ({
  ...(await importOriginal()),
  loungeApi: {
    getLeaderboard: vi.fn(async () => ({ data: [], totalCount: 0 })),
    getPlayerLeaderboardEntry: vi.fn(),
  },
}));

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname + location.search}</p>;
}

const renderAt = (url) =>
  render(
    <SettingsProvider>
      <MemoryRouter initialEntries={[url]}>
        <Link to="/leaderboard">Leaderboard nav link</Link>
        <Routes>
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/player/:playerName" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    </SettingsProvider>,
  );

const leaderboardRow = (name, overallRank, extra = {}) => ({
  id: overallRank,
  name,
  overallRank,
  countryCode: "JP",
  mmr: 15000 - overallRank,
  maxMmr: 15500,
  mmrRank: { name: "Master" },
  maxMmrRank: { name: "Grandmaster" },
  lastWeekRankChange: 0,
  winRate: 0.6,
  eventsPlayed: 100,
  ...extra,
});

describe("Leaderboard table", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    loungeApi.getLeaderboard.mockResolvedValue({
      data: [
        leaderboardRow("Akagane", 1),
        leaderboardRow("Guti", 2, { winRate: undefined, mmrRank: undefined }),
      ],
      totalCount: 120,
    });
  });

  it("renders players, including rows with missing fields", async () => {
    renderAt("/leaderboard");

    expect(
      await screen.findByRole("button", { name: "View profile for Akagane" }),
    ).toBeTruthy();
    expect(screen.getByText("60.0%")).toBeTruthy();
    expect(screen.getByText("N/A")).toBeTruthy();
    expect(screen.getByText("Page 1 of 3")).toBeTruthy();
  });

  it("opens a player's profile for the selected season and ladder", async () => {
    renderAt("/leaderboard?season=2&mmrType=12");

    const profileButton = await screen.findByRole("button", {
      name: "View profile for Guti",
    });
    await act(async () => {
      fireEvent.click(profileButton);
    });

    expect(screen.getByTestId("location").textContent).toBe(
      "/player/Guti?season=2&mmrType=12",
    );
  });

  it("requests the next page", async () => {
    renderAt("/leaderboard");
    await screen.findByText("Page 1 of 3");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Next →" }));
    });

    await waitFor(() =>
      expect(loungeApi.getLeaderboard).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2, pageSize: 50 }),
        expect.anything(),
      ),
    );
  });
});

describe("Leaderboard URL sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    loungeApi.getLeaderboard.mockResolvedValue({ data: [], totalCount: 0 });
  });

  it("reads filters from the URL on load", async () => {
    renderAt("/leaderboard?minMmr=8000");

    expect(screen.getByLabelText("Min MMR").value).toBe("8000");
    await waitFor(() =>
      expect(loungeApi.getLeaderboard).toHaveBeenCalledWith(
        expect.objectContaining({ minMmr: "8000" }),
        expect.anything(),
      ),
    );
  });

  it("resets filters when the nav link to the leaderboard is clicked", async () => {
    renderAt("/leaderboard?minMmr=8000&country=JP");

    await act(async () => {
      fireEvent.click(screen.getByText("Leaderboard nav link"));
    });

    expect(screen.getByLabelText("Min MMR").value).toBe("");
    expect(screen.getByLabelText("Country").value).toBe("");
    await waitFor(() =>
      expect(loungeApi.getLeaderboard).toHaveBeenLastCalledWith(
        expect.objectContaining({ minMmr: "", country: "" }),
        expect.anything(),
      ),
    );
  });

  it("keeps filters typed on the page (its own URL updates do not reset it)", async () => {
    renderAt("/leaderboard");

    await act(async () => {
      fireEvent.change(screen.getByLabelText("Min MMR"), {
        target: { value: "9000" },
      });
    });

    expect(screen.getByLabelText("Min MMR").value).toBe("9000");
    await waitFor(() =>
      expect(loungeApi.getLeaderboard).toHaveBeenLastCalledWith(
        expect.objectContaining({ minMmr: "9000" }),
        expect.anything(),
      ),
    );
  });
});

describe("Leaderboard extras", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    loungeApi.getLeaderboard.mockImplementation(async ({ page = 1 }) => ({
      data: [
        leaderboardRow(page === 3 ? "Target" : "Someone", (page - 1) * 50 + 1),
      ],
      totalCount: 400,
    }));
  });

  it("finds a player's page from their overall rank, clearing filters", async () => {
    loungeApi.getPlayerLeaderboardEntry.mockResolvedValue({
      name: "Target",
      overallRank: 120,
    });
    // Filtered down to a single page: finding must not clamp to it
    loungeApi.getLeaderboard.mockImplementation(async ({ page = 1, minMmr }) => ({
      data: [
        leaderboardRow(page === 3 ? "Target" : "Someone", (page - 1) * 50 + 1),
      ],
      totalCount: minMmr ? 40 : 400,
    }));
    renderAt("/leaderboard?minMmr=8000&country=JP");
    await screen.findByText("Page 1 of 1");

    fireEvent.change(screen.getByRole("combobox", { name: "Find a player's position" }), {
      target: { value: "target" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Find" }));
    });

    expect(loungeApi.getPlayerLeaderboardEntry).toHaveBeenCalledWith(
      "target",
      CURRENT_SEASON,
      24,
      expect.anything(),
    );
    await waitFor(() =>
      expect(loungeApi.getLeaderboard).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 3, minMmr: "", country: "", sortBy: "mmr" }),
        expect.anything(),
      ),
    );
    const row = await screen.findByRole("row", { current: true });
    expect(row.textContent).toContain("Target");
    expect(screen.getByLabelText("Min MMR").value).toBe("");
  });

  it("says when the player isn't on the ladder", async () => {
    const notFound = new Error("Player not found");
    notFound.status = 404;
    loungeApi.getPlayerLeaderboardEntry.mockRejectedValue(notFound);
    renderAt("/leaderboard");
    await screen.findByText("Page 1 of 8");

    fireEvent.change(screen.getByRole("combobox", { name: "Find a player's position" }), {
      target: { value: "Nobody" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Find" }));
    });

    expect(screen.getByRole("alert").textContent).toBe(
      "Nobody isn't on this ladder",
    );
  });

  it("jumps to a page", async () => {
    renderAt("/leaderboard");
    await screen.findByText("Page 1 of 8");

    fireEvent.change(screen.getByLabelText("Go to page:"), {
      target: { value: "5" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Go" }));
    });

    await waitFor(() =>
      expect(loungeApi.getLeaderboard).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 5 }),
        expect.anything(),
      ),
    );
  });
});

describe("Leaderboard request budget and URL params", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    loungeApi.getLeaderboard.mockResolvedValue({ data: [], totalCount: 0 });
  });

  it("sends one request for an MMR bound typed a digit at a time", async () => {
    vi.useFakeTimers();
    try {
      renderAt("/leaderboard");
      await act(async () => vi.advanceTimersByTime(10));
      const before = loungeApi.getLeaderboard.mock.calls.length;

      const input = screen.getByLabelText("Min MMR");
      for (const value of ["8", "80", "800", "8000"]) {
        fireEvent.change(input, { target: { value } });
        await act(async () => vi.advanceTimersByTime(100));
      }
      expect(input.value).toBe("8000");
      // The debounce settles, then the fetch runs on its own 0 ms timer
      await act(async () => vi.advanceTimersByTime(1000));
      await act(async () => vi.advanceTimersByTime(10));

      const calls = loungeApi.getLeaderboard.mock.calls.slice(before);
      expect(calls).toHaveLength(1);
      expect(calls[0][0]).toEqual(expect.objectContaining({ minMmr: "8000", page: 1 }));
    } finally {
      vi.useRealTimers();
    }
  });

  it("doesn't send a bound the API would reject", async () => {
    vi.useFakeTimers();
    try {
      renderAt("/leaderboard");
      await act(async () => vi.advanceTimersByTime(10));

      fireEvent.change(screen.getByLabelText("Max Events"), {
        target: { value: "-5" },
      });
      await act(async () => vi.advanceTimersByTime(1000));
      await act(async () => vi.advanceTimersByTime(10));

      expect(loungeApi.getLeaderboard).toHaveBeenLastCalledWith(
        expect.objectContaining({ maxEventsPlayed: "" }),
        expect.anything(),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("ignores page values from the URL that the API can't take", async () => {
    renderAt("/leaderboard?page=abc&pageSize=1000&season=x&mmrType=13&minMmr=1.5");

    await waitFor(() => expect(loungeApi.getLeaderboard).toHaveBeenCalled());
    expect(loungeApi.getLeaderboard.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        page: 1,
        pageSize: 50,
        season: CURRENT_SEASON,
        mmrType: 24,
        minMmr: "",
      }),
    );
  });

  it("says when a found player is still in placement", async () => {
    loungeApi.getPlayerLeaderboardEntry.mockResolvedValue({ name: "Sam" });
    renderAt("/leaderboard");
    await waitFor(() => expect(loungeApi.getLeaderboard).toHaveBeenCalled());

    fireEvent.change(screen.getByRole("combobox", { name: "Find a player's position" }), {
      target: { value: "sam" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Find" }));
    });

    expect(screen.getByRole("alert").textContent).toBe(
      "Sam is still in placement, so has no position yet",
    );
  });
});
