import "@testing-library/jest-dom";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";

const mockGet = jest.fn();
jest.mock("axios", () => ({
  create: () => ({
    get: (...args) => mockGet(...args),
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() },
    },
  }),
}));

jest.mock("../../../../../utils/axiosConfig", () => ({
  applyAuthInterceptors: jest.fn(),
}));

jest.mock("../../../../../components/common/QuestionMediaList", () => () => null);

import StudentExerciseResultView from "./StudentExerciseResultView";

const SAMPLE_QUESTIONS = [
  {
    id: "q-1",
    intitule: "Combien font 2 + 2 ?",
    typeQuestion: "QCM",
    points: 2,
    choixReponses: [
      { id: "c-1", texte: "3", estCorrect: false, ordreAffichage: 1 },
      { id: "c-2", texte: "4", estCorrect: true, ordreAffichage: 2 },
    ],
  },
  {
    id: "q-2",
    intitule: "Capitale du Cameroun ?",
    typeQuestion: "REPONSE_COURTE",
    points: 2,
    reponse: "Yaoundé",
  },
];

const SAMPLE_ANSWERS = [
  { questionId: "q-1", reponseUtilisateur: "3", estCorrecte: false, note: "0/2" },
  { questionId: "q-2", reponseUtilisateur: "Yaoundé", estCorrecte: true, note: "2/2" },
];

describe("StudentExerciseResultView — answers & expected answers visibility", () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockGet.mockImplementation((url) => {
      if (url.startsWith("/questions/exercise/")) {
        return Promise.resolve({ data: SAMPLE_QUESTIONS });
      }
      if (url.startsWith("/reponses/utilisateur/")) {
        return Promise.resolve({ data: SAMPLE_ANSWERS });
      }
      return Promise.resolve({ data: [] });
    });
  });

  test("shows student answers and professor expected answers once graded", async () => {
    render(
      <StudentExerciseResultView
        exerciseId="ex-1"
        exerciseName="Devoir Maths"
        learnerId="stu-1"
        learnerName=""
        participation={{ etatSoumission: "CORRIGE", note: "10/20" }}
        deadline={new Date(Date.now() + 86400_000).toISOString()}
        onBack={jest.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Combien font 2 + 2 ?")).toBeInTheDocument();
    });
    expect(screen.getAllByText(/Bonne réponse attendue \(Professeur\)/i)).toHaveLength(2);
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getAllByText("Yaoundé").length).toBeGreaterThanOrEqual(2);
  });

  test("shows professor expected answers once deadline has passed even if not graded", async () => {
    render(
      <StudentExerciseResultView
        exerciseId="ex-1"
        exerciseName="Devoir Maths"
        learnerId="stu-1"
        learnerName=""
        participation={null}
        deadline={new Date(Date.now() - 3600_000).toISOString()}
        onBack={jest.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Combien font 2 + 2 ?")).toBeInTheDocument();
    });
    expect(screen.getAllByText(/Bonne réponse attendue \(Professeur\)/i)).toHaveLength(2);
    expect(screen.getByText("4")).toBeInTheDocument();
  });

  test("hides professor expected answers before grading and before deadline", async () => {
    render(
      <StudentExerciseResultView
        exerciseId="ex-1"
        exerciseName="Devoir Maths"
        learnerId="stu-1"
        learnerName=""
        participation={{ etatSoumission: "EN_ATTENTE_CORRECTION" }}
        deadline={new Date(Date.now() + 86400_000).toISOString()}
        onBack={jest.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Combien font 2 + 2 ?")).toBeInTheDocument();
    });
    expect(screen.queryByText(/Bonne réponse attendue \(Professeur\)/i)).not.toBeInTheDocument();
  });

  test("parent view labels child's answers and displays professor expected answers", async () => {
    render(
      <StudentExerciseResultView
        exerciseId="ex-1"
        exerciseName="Devoir Maths"
        learnerId="child-1"
        learnerName="Léo"
        participation={{ etatSoumission: "CORRIGE", note: "10/20" }}
        deadline={new Date(Date.now() - 3600_000).toISOString()}
        onBack={jest.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Réponse de Léo")).toHaveLength(2);
    });
    expect(screen.getAllByText(/Bonne réponse attendue \(Professeur\)/i)).toHaveLength(2);
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
  });
});
