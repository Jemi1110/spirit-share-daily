import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { getBiblePosition, getPassagePath, getUploadedBibleId } from '@/hooks/useBible';
import { documentAPI, getToken } from '@/services/api';
import { canOpen, getTitle, type LibraryDocument } from '@/utils/library';

const ALLOWED_EXTENSIONS = /\.(pdf|epub|txt|json|xml)$/i;

/** What can be done with the files of the library, from any page */
export const useBookActions = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isUploading, setIsUploading] = useState(false);

  const refresh = () => Promise.all(
    ['documents', 'library', 'shelves'].map(key => queryClient.invalidateQueries({ queryKey: [key] }))
  );

  const open = (document: LibraryDocument) => {
    if (document.is_bible) navigate(getPassagePath(getUploadedBibleId(document.id), getBiblePosition().chapterId));
    else navigate(`/collaborative-reader/${document.id}`);
  };

  const upload = async (file: File) => {
    if (!getToken()) {
      toast.info('Inicia sesión para subir tus libros', { action: { label: 'Iniciar sesión', onClick: () => navigate('/auth') } });
      return;
    }
    if (!ALLOWED_EXTENSIONS.test(file.name)) {
      toast.error('Ese tipo de archivo no se puede abrir. Sube un EPUB, PDF, TXT, o una Biblia en XML o JSON.');
      return;
    }
    const formData = new FormData();
    formData.append('file', file);
    formData.append('name', file.name);
    formData.append('description', '');

    setIsUploading(true);
    try {
      const document = await documentAPI.upload(formData) as LibraryDocument;
      await refresh();
      toast.success(`${getTitle(document)} está en tu biblioteca`);
      if (canOpen(document)) open(document);
    } catch {
      toast.error('No se pudo subir el archivo. Inténtalo otra vez.');
    } finally {
      setIsUploading(false);
    }
  };

  const share = async (document: LibraryDocument) => {
    const email = window.prompt('¿Con quién quieres compartirlo? Escribe su correo:')?.trim();
    if (!email) return;
    try {
      await documentAPI.share(document.id, email);
      await refresh();
      toast.success(`Compartido con ${email}`);
    } catch {
      toast.error('No se pudo compartir. Revisa que esa persona tenga cuenta en Strahan.');
    }
  };

  /** Whether it was deleted: they can change their mind */
  const remove = async (document: LibraryDocument) => {
    if (!window.confirm(`¿Eliminar «${getTitle(document)}»? También se borrarán sus notas. No se puede deshacer.`)) return false;
    try {
      await documentAPI.delete(document.id);
    } catch {
      toast.error('No se pudo eliminar');
      return false;
    }
    await refresh();
    toast.success('Eliminado');
    return true;
  };

  return { open, upload, isUploading, share, remove };
};
