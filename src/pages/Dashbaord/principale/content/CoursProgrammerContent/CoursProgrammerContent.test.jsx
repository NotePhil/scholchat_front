import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CoursProgrammerContent from "./CoursProgrammerContent";
import ProfessorCoursesContent from "../ProfessorsContent/ProfessorCoursesContent";
import { coursService } from "../../../../../services/CoursService";
import { classService } from "../../../../../services/ClassService";
import { matiereService } from "../../../../../services/MatiereService";
import { coursProgrammerService } from "../../../../../services/coursProgrammerService";
import { userService } from "../../../../../services/userService";

jest.mock("antd", () => ({
  message: {
    loading: jest.fn(),
    destroy: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    success: jest.fn(),
    warning: jest.fn(),
  },
}));

jest.mock("../../../../../services/CoursService", () => ({
  coursService: {
    getCoursByProfesseur: jest.fn(),
    getCoursAccessibles: jest.fn(),
    getCoursWithChapitres: jest.fn(),
  },
}));

jest.mock("../../../../../services/ClassService", () => ({
  classService: {
    obtenirClassesUtilisateur: jest.fn(),
  },
  classEtatLabel: (e) => e,
}));

jest.mock("../../../../../services/MatiereService", () => ({
  matiereService: {
    getAllMatieres: jest.fn(),
  },
}));

jest.mock("../../../../../services/coursProgrammerService", () => ({
  coursProgrammerService: {
    obtenirProgrammationAccessible: jest.fn(),
    obtenirProgrammationParProfesseur: jest.fn(),
    obtenirProgrammationParClasse: jest.fn(),
    programmerCours: jest.fn(),
    mettreAJourCoursProgramme: jest.fn(),
    supprimerCoursProgramme: jest.fn(),
    demarrerCours: jest.fn(),
    terminerCours: jest.fn(),
    annulerCours: jest.fn(),
  },
}));

jest.mock("../../../../../services/userService", () => ({
  userService: {
    getUserById: jest.fn(),
  },
}));

jest.mock("../../../../../services/accederService", () => ({
  __esModule: true,
  default: {
    obtenirUtilisateursAvecAcces: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock("../../../../../services/LiveSessionService", () => ({
  __esModule: true,
  default: {
    startSession: jest.fn(),
    getCourseSessionHistory: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock("./LiveSession/LiveSession", () => () => <div>LiveSessionMock</div>);
jest.mock("./LiveSession/SessionLauncher", () => () => <div>SessionLauncherMock</div>);

const futureIso = (days) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

const MOCK_COURSES = [
  {
    id: "c-1",
    titre: "Algèbre Linéaire",
    description: "Matrices et espaces vectoriels",
    etat: "PUBLIE",
    matiere: { nom: "Mathématiques" },
  },
  {
    id: "c-2",
    titre: "Physique Quantique",
    description: "Introduction",
    etat: "BROUILLON",
    matiere: { nom: "Physique" },
  },
];

const MOCK_CLASSES = [
  { id: "cls-1", nom: "Terminale S" },
  { id: "cls-2", nom: "Première C" },
];

const MOCK_ACCESSIBLE_PROGS = [
  {
    id: "cp-1",
    coursId: "c-1",
    professeurId: "prof-1",
    dateCoursPrevue: futureIso(2),
    etatCoursProgramme: "PLANIFIE",
    lieu: "Salle 204",
    description: "Cours magistral",
    classesIds: ["cls-1"],
  },
  // Duplicate id to verify deduplication
  {
    id: "cp-1",
    coursId: "c-1",
    professeurId: "prof-1",
    dateCoursPrevue: futureIso(2),
    etatCoursProgramme: "PLANIFIE",
    lieu: "Salle 204",
    description: "Cours magistral",
    classesIds: ["cls-1"],
  },
  // Another professor's scheduled course in same class
  {
    id: "cp-other",
    coursId: "c-99",
    professeurId: "prof-2",
    dateCoursPrevue: futureIso(3),
    etatCoursProgramme: "PLANIFIE",
    lieu: "Labo B",
    classesIds: ["cls-1"],
  },
];

const MOCK_OWN_PROGS = [
  {
    id: "cp-1",
    coursId: "c-1",
    professeurId: "prof-1",
    dateCoursPrevue: futureIso(2),
    etatCoursProgramme: "PLANIFIE",
    lieu: "Salle 204",
    classesIds: ["cls-1"],
  },
  // Own finished session only returned by by-professeur
  {
    id: "cp-done",
    coursId: "c-2",
    professeurId: "prof-1",
    dateCoursPrevue: futureIso(4),
    etatCoursProgramme: "TERMINE",
    lieu: "Salle 105",
    classesIds: ["cls-2"],
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("userId", "prof-1");
  localStorage.setItem("userRole", "ROLE_PROFESSOR");

  coursService.getCoursByProfesseur.mockResolvedValue(MOCK_COURSES);
  coursService.getCoursAccessibles.mockResolvedValue([
    ...MOCK_COURSES,
    { id: "c-99", titre: "Chimie Organique", description: "" },
  ]);
  classService.obtenirClassesUtilisateur.mockResolvedValue(MOCK_CLASSES);
  matiereService.getAllMatieres.mockResolvedValue([]);
  coursProgrammerService.obtenirProgrammationAccessible.mockResolvedValue(
    MOCK_ACCESSIBLE_PROGS,
  );
  coursProgrammerService.obtenirProgrammationParProfesseur.mockResolvedValue(
    MOCK_OWN_PROGS,
  );
  userService.getUserById.mockResolvedValue({
    id: "prof-2",
    prenom: "Marie",
    nom: "Curie",
  });
});

describe("CoursProgrammerContent", () => {
  test("merges/deduplicates API results, renders Retour button, groups by class, and respects ownership/delete rules", async () => {
    const onBack = jest.fn();

    render(
      <MemoryRouter>
        <CoursProgrammerContent onBack={onBack} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Algèbre Linéaire")).toBeInTheDocument();
    });

    // Deduplicated total: cp-1, cp-other, cp-done = 3
    expect(screen.getByText("Chimie Organique")).toBeInTheDocument();
    expect(screen.getByText("Physique Quantique")).toBeInTheDocument();
    expect(screen.getByText("Marie Curie")).toBeInTheDocument();

    // Grouped by class headers
    expect(screen.getAllByText("Terminale S").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Première C").length).toBeGreaterThan(0);

    // Ownership rules: only 1 Démarrer button (own PLANIFIE cp-1; NOT cp-other)
    expect(screen.getAllByTitle("Démarrer le cours")).toHaveLength(1);
    // Delete only allowed on own TERMINE/ANNULE (cp-done)
    expect(screen.getAllByTitle("Supprimer")).toHaveLength(1);

    // Retour button returns to Gestion des Cours
    fireEvent.click(screen.getByTitle("Retour à la gestion des cours"));
    expect(onBack).toHaveBeenCalledTimes(1);

    // Switch to Grille and Liste modes
    fireEvent.click(screen.getByTitle("Grille"));
    expect(screen.getByText("Algèbre Linéaire")).toBeInTheDocument();

    fireEvent.click(screen.getByTitle("Liste"));
    expect(screen.getByText("Algèbre Linéaire")).toBeInTheDocument();

    // Open inline form and click Retour to go back to list
    fireEvent.click(screen.getByRole("button", { name: /Programmer un cours/i }));
    await waitFor(() => {
      expect(screen.getByText("Détails de la programmation")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Retour/i }));
    await waitFor(() => {
      expect(screen.getByText("Programmations")).toBeInTheDocument();
    });
  });
});

describe("ProfessorCoursesContent (Gestion des Cours)", () => {
  test("shows Mes cours and Cours programmés tabs and handles Retour navigation", async () => {
    const onBack = jest.fn();
    const setActiveTab = jest.fn();

    render(
      <MemoryRouter>
        <ProfessorCoursesContent onBack={onBack} setActiveTab={setActiveTab} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Gestion des Cours")).toBeInTheDocument();
      expect(screen.getByText("Algèbre Linéaire")).toBeInTheDocument();
    });

    // Both segmented tabs are visible
    const mesCoursTab = screen.getByRole("tab", { name: /Mes cours/i });
    const progTab = screen.getByRole("tab", { name: /Cours programmés/i });
    expect(mesCoursTab).toHaveAttribute("aria-selected", "true");
    expect(progTab).toHaveAttribute("aria-selected", "false");

    // Switch to Cours programmés tab
    fireEvent.click(progTab);
    await waitFor(() => {
      expect(progTab).toHaveAttribute("aria-selected", "true");
      expect(screen.getByText("Programmations")).toBeInTheDocument();
    });

    // Clicking Retour while on Cours programmés returns to Mes cours tab
    fireEvent.click(screen.getByTitle("Retour à Mes cours"));
    await waitFor(() => {
      expect(mesCoursTab).toHaveAttribute("aria-selected", "true");
    });
    expect(onBack).not.toHaveBeenCalled();

    // Clicking Retour while on Mes cours calls onBack
    fireEvent.click(screen.getByTitle("Retour au tableau de bord"));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
