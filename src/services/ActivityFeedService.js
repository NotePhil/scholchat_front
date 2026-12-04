import axios from "axios";
import { applyAuthInterceptors } from "../utils/axiosConfig";
import { toServerDateTime } from "../utils/dateUtils";

const BASE_URL = process.env.REACT_APP_API_BASE_URL;

const activityFeedApi = axios.create({
  baseURL: BASE_URL,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

applyAuthInterceptors(activityFeedApi);

/**
 * Erreur d'un appel /evenements : le message du serveur tel quel quand il y en a un (ex. 400 « La date
 * de fin est obligatoire », 403 « changez de profil… »), sinon l'ancien libellé technique.
 */
const eventApiError = (error, fallbackPrefix) => {
  const serverMessage = error?.response?.data?.message;
  const wrapped = new Error(
    typeof serverMessage === "string" && serverMessage.trim()
      ? serverMessage
      : `${fallbackPrefix}: ${error?.message || "unknown error"}`
  );
  wrapped.status = error?.response?.status;
  wrapped.serverMessage = !!serverMessage;
  return wrapped;
};

class ActivityFeedService {
  getCurrentUser() {
    try {
      const userId = localStorage.getItem("userId");
      const userEmail = localStorage.getItem("userEmail");
      const username = localStorage.getItem("username");
      const userRole = localStorage.getItem("userRole");

      const decodedToken = JSON.parse(
        localStorage.getItem("decodedToken") || "{}"
      );
      const authResponse = JSON.parse(
        localStorage.getItem("authResponse") || "{}"
      );

      return {
        id: userId || authResponse.userId || "unknown",
        name:
          username ||
          authResponse.username ||
          userEmail?.split("@")[0] ||
          "Current User",
        email:
          userEmail ||
          decodedToken.sub ||
          authResponse.userEmail ||
          "user@example.com",
        role: userRole || authResponse.userType || "student",
        avatar: "/api/placeholder/48/48",
      };
    } catch (error) {
      console.error("Error getting current user:", error);
      return {
        id: "unknown",
        name: "Current User",
        email: "user@example.com",
        role: "student",
        avatar: "/api/placeholder/48/48",
      };
    }
  }

  getValidUserId() {
    const userId = localStorage.getItem("userId");
    const authResponse = JSON.parse(
      localStorage.getItem("authResponse") || "{}"
    );

    const finalUserId = userId || authResponse.userId;

    if (!finalUserId || finalUserId.includes("@") || finalUserId === "user_1") {
      console.error("Invalid or missing userId detected:", finalUserId);
      throw new Error("Authentication error: Invalid user ID");
    }

    return finalUserId;
  }

  async getCreatorId() {
    const userId = localStorage.getItem("userId");
    const authResponse = JSON.parse(localStorage.getItem("authResponse") || "{}");

    // Always use the actual logged-in user's ID as the creator
    const finalId = userId || authResponse.userId;
    console.log('========================');
    
    return finalId;
  }

  /** @param {string} [eleveId] fil vu pour cet élève (l'élève lui-même ou l'enfant sélectionné d'un parent) */
  async getActivities(eleveId) {
    try {
      const response = await activityFeedApi.get("/evenements", {
        params: eleveId ? { eleveId } : undefined,
      });
      return response.data || [];
    } catch (error) {
      console.error("Failed to fetch events:", error);
      return [];
    }
  }

  /**
   * Paginated fetch. Returns { content, page, size, totalElements, totalPages, last }.
   * @param {number} page  0-based page index
   * @param {number} size  number of events per page (default 10)
   * @param {string} [eleveId] fil vu pour cet élève (l'élève lui-même ou l'enfant sélectionné
   *   d'un parent) : le backend ne renvoie alors que les événements publics et ceux qui ciblent
   *   les classes de cet élève.
   */
  async getActivitiesPaged(page = 0, size = 10, eleveId) {
    try {
      const response = await activityFeedApi.get("/evenements/pagines", {
        params: eleveId ? { page, size, eleveId } : { page, size },
      });
      return response.data;
    } catch (error) {
      console.error("Failed to fetch paged events:", error);
      throw error;
    }
  }

  async likeEvent(eventId) {
    try {
      await activityFeedApi.post(`/evenements/${eventId}/like`);
      return true;
    } catch (error) {
      console.error("Failed to like event:", error);
      throw error;
    }
  }

  async commentOnEvent(eventId, comment) {
    try {
      const res = await activityFeedApi.post(`/evenements/${eventId}/comment`, { content: comment });
      // Created comment (id, createdByPrenom / createdByNom…); `true` if the server sent no body.
      return res?.data || true;
    } catch (error) {
      console.error("Failed to comment on event:", error);
      throw error;
    }
  }

  /**
   * DELETE /evenements/{eventId}/comment/{commentId} — allowed for the comment's author, the
   * publication's author, admins and managers of a targeted class (403 otherwise).
   */
  async deleteComment(eventId, commentId) {
    await activityFeedApi.delete(`/evenements/${eventId}/comment/${commentId}`);
    return true;
  }

  async joinEvent(eventId) {
    try {
      await activityFeedApi.post(`/evenements/${eventId}/join`);
      return true;
    } catch (error) {
      console.error("Failed to join event:", error);
      throw error;
    }
  }

  async unjoinEvent(eventId) {
    try {
      await activityFeedApi.post(`/evenements/${eventId}/unjoin`);
      return true;
    } catch (error) {
      console.error("Failed to unjoin event:", error);
      throw error;
    }
  }

  async editEvent(eventId, eventData) {
    try {
      const createurId = await this.getCreatorId();
      if (!createurId) {
        throw new Error("Professor ID not found. Please ensure you are logged in as a professor.");
      }

      let cleanedMedias = [];
      if (eventData.medias && eventData.medias.length > 0) {
        cleanedMedias = eventData.medias.map(media => ({
          ...(media.id ? { id: media.id } : {}),  // preserve id so backend keeps existing media rows
          fileName: media.fileName,
          filePath: media.filePath,
          fileType: media.fileType || media.mediaType || "IMAGE",
          contentType: media.contentType,
          fileSize: media.fileSize,
          mediaType: media.mediaType || "IMAGE",
          bucketName: media.bucketName || "scholchat"
        }));
      }

      const eventPayload = {
        titre: eventData.titre,
        description: eventData.description,
        lieu: eventData.lieu,
        heureDebut: toServerDateTime(eventData.heureDebut),
        heureFin: toServerDateTime(eventData.heureFin),
        etat: "PLANIFIE",
        createurId: createurId,
        participantsIds: eventData.participantsIds || [],
        medias: cleanedMedias,
        visibility: eventData.visibility,
        classesIds: eventData.classesIds || eventData.selectedClasses || []
      };

      console.log("Updating event with payload:", eventPayload);
      
      const response = await activityFeedApi.put(`/evenements/${eventId}`, eventPayload);
      
      console.log('Event update response:', response.data);
      
      return response.data;
    } catch (error) {
      console.error("Failed to update event:", error);
      console.error("Error details:", error.response?.data);
      
      throw eventApiError(error, "Failed to update event");
    }
  }

  async deleteEvent(eventId) {
    try {
      console.log("Deleting event with ID:", eventId);
      
      const response = await activityFeedApi.delete(`/evenements/${eventId}`);
      
      console.log('Event deletion response:', response.data);
      
      return response.data;
    } catch (error) {
      console.error("Failed to delete event:", error);
      console.error("Error details:", error.response?.data);
      
      throw eventApiError(error, "Failed to delete event");
    }
  }

  async createEvent(eventData) {
    try {
      const createurId = await this.getCreatorId();
      if (!createurId) {
        throw new Error("Professor ID not found. Please ensure you are logged in as a professor.");
      }

      let cleanedMedias = [];
      if (eventData.medias && eventData.medias.length > 0) {
        cleanedMedias = eventData.medias.map(media => ({
          fileName: media.fileName,
          filePath: media.filePath,
          fileType: media.fileType || media.mediaType || "IMAGE",
          contentType: media.contentType,
          fileSize: media.fileSize,
          mediaType: media.mediaType || "IMAGE",
          bucketName: media.bucketName || "ressources"
        }));
        
        console.log('Cleaned medias:', cleanedMedias);
      }

      const eventPayload = {
        titre: eventData.titre,
        description: eventData.description,
        lieu: eventData.lieu,
        heureDebut: toServerDateTime(eventData.heureDebut),
        heureFin: toServerDateTime(eventData.heureFin),
        etat: "PLANIFIE",
        createurId: createurId,
        participantsIds: eventData.participantsIds || [],
        medias: cleanedMedias,
        visibility: eventData.visibility,
        classesIds: eventData.classesIds || eventData.selectedClasses || []
      };

      console.log("Creating event with payload:", eventPayload);
      
      const response = await activityFeedApi.post("/evenements", eventPayload);
      
      console.log('Event creation response:', response.data);
      
      return response.data;
    } catch (error) {
      console.error("Failed to create event:", error);
      console.error("Error details:", error.response?.data);
      
      // 400 lié aux dates (fin obligatoire / postérieure au début) : inutile de réessayer sans médias.
      const dateRefused = /date de fin|heureFin/i.test(error.response?.data?.message || "");
      if (error.response?.status === 400 && eventData.medias?.length > 0 && !dateRefused) {
        console.warn('Retrying event creation without media due to error');
        const eventWithoutMedia = { ...eventData, medias: [] };
        return this.createEvent(eventWithoutMedia);
      }
      
      throw eventApiError(error, "Failed to create event");
    }
  }
}

export const activityFeedService = new ActivityFeedService();