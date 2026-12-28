import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Member } from '@/hooks/useGroups';
import { getToken, meetingAPI } from '@/services/api';

export interface MeetingAnswer {
  user: Member;
  text: string;
  /** With the whole group. Otherwise, only who leads it sees it */
  is_shared: boolean;
}

export interface MeetingQuestion {
  id: string;
  text: string;
  answers: MeetingAnswer[];
}

export interface Meeting {
  id: string;
  group: string;
  group_name: string;
  starts_at: string;
  /** An address, or the link of a video call */
  place: string;
  reading: string;
  questions: MeetingQuestion[];
}

export type MeetingData = Pick<Meeting, 'group' | 'starts_at' | 'place' | 'reading'> & {
  /** Of who writes it, for the emails */
  time_zone: string;
  questions: { id?: string; text: string }[];
};

const LASTS_MS = 3 * 60 * 60 * 1000;

/** Until a few hours after it starts */
export const isUpcoming = (meeting: Meeting) => new Date(meeting.starts_at).getTime() + LASTS_MS > Date.now();

/** "jueves, 7 de enero, 19:30", in the reader's time */
export const formatMeetingDate = (date: string) =>
  new Date(date).toLocaleString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

/** The meetings of a group, or of all the user's, from the earliest to the latest */
export const useMeetings = (groupId?: string) => useQuery({
  queryKey: ['meetings', groupId ?? 'all'],
  queryFn: () => meetingAPI.getAll(groupId) as Promise<Meeting[]>,
  enabled: !!getToken(),
});

export const useMeetingMutations = () => {
  const queryClient = useQueryClient();
  const options = (message: string) => ({
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['meetings'] }),
    onError: () => toast.error(message, { description: 'Inténtalo otra vez en un momento.' }),
  });
  return {
    save: useMutation({
      mutationFn: ({ id, data }: { id?: string; data: MeetingData }) => (id ? meetingAPI.update(id, data) : meetingAPI.create(data)),
      ...options('No se pudo guardar la reunión'),
    }),
    remove: useMutation({ mutationFn: (id: string) => meetingAPI.delete(id), ...options('No se pudo eliminar la reunión') }),
    answer: useMutation({
      mutationFn: ({ id, ...data }: { id: string; question: string; text: string; is_shared: boolean }) => meetingAPI.answer(id, data),
      ...options('No se pudo guardar tu respuesta'),
    }),
  };
};
