'use server';

import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase';
import {
  clearSessionCookie,
  getCurrentMember,
  hashPin,
  setSessionCookie,
  verifyPin,
} from '@/lib/auth';

export async function loginOrRegisterPin(memberId: string, pin: string) {
  if (!/^\d{4}$/.test(pin)) {
    return { error: 'El PIN debe ser de exactamente 4 números.' };
  }

  const { data: member, error } = await supabaseAdmin
    .from('members')
    .select('id, name, pin_hash')
    .eq('id', memberId)
    .eq('is_active', true)
    .single();

  if (error || !member) {
    return { error: 'Miembro no encontrado.' };
  }

  // Si es su primera vez entrando, guarda su PIN elegido
  if (!member.pin_hash) {
    const newHash = hashPin(pin);
    await supabaseAdmin
      .from('members')
      .update({ pin_hash: newHash })
      .eq('id', member.id);

    await setSessionCookie(member.id);
    revalidatePath('/');
    return { success: true };
  }

  // Si ya tiene PIN, validarlo
  const isValid = verifyPin(pin, member.pin_hash);
  if (!isValid) {
    return { error: `PIN incorrecto para ${member.name}.` };
  }

  await setSessionCookie(member.id);
  revalidatePath('/');
  return { success: true };
}

export async function logoutAction() {
  await clearSessionCookie();
  revalidatePath('/');
}

export async function updateProfileSettingsAction(input: {
  name: string;
  avatarColor: string;
  currentPin?: string;
  newPin?: string;
  removePin?: boolean;
}) {
  const currentMember = await getCurrentMember();
  if (!currentMember) {
    return { error: 'Debes iniciar sesión para editar tu perfil.' };
  }

  const cleanName = input.name.trim();
  if (cleanName.length < 2 || cleanName.length > 30) {
    return { error: 'El nombre debe tener entre 2 y 30 caracteres.' };
  }

  const cleanColor = /^#[0-9A-Fa-f]{6}$/.test(input.avatarColor)
    ? input.avatarColor
    : currentMember.avatar_color;

  // Verificar que otro integrante activo no tenga exactamente el mismo nombre
  const { data: duplicateMember } = await supabaseAdmin
    .from('members')
    .select('id')
    .eq('is_active', true)
    .neq('id', currentMember.id)
    .ilike('name', cleanName)
    .maybeSingle();

  if (duplicateMember) {
    return { error: 'Ya existe otro integrante con ese nombre.' };
  }

  const { data: memberRecord, error: fetchError } = await supabaseAdmin
    .from('members')
    .select('pin_hash')
    .eq('id', currentMember.id)
    .single();

  if (fetchError || !memberRecord) {
    return { error: 'No se pudo verificar tu cuenta.' };
  }

  const updates: {
    name: string;
    avatar_color: string;
    pin_hash?: string | null;
  } = {
    name: cleanName,
    avatar_color: cleanColor,
  };

  const wantsPinChange = Boolean(input.newPin && input.newPin.trim().length > 0);
  const wantsPinRemoval = Boolean(input.removePin);

  if (wantsPinChange || wantsPinRemoval) {
    if (memberRecord.pin_hash) {
      const providedCurrent = (input.currentPin || '').trim();
      if (!/^\d{4}$/.test(providedCurrent)) {
        return { error: 'Ingresa tu código actual de 4 dígitos para modificarlo.' };
      }
      if (!verifyPin(providedCurrent, memberRecord.pin_hash)) {
        return { error: 'El código actual es incorrecto.' };
      }
    }

    if (wantsPinRemoval) {
      updates.pin_hash = null;
    } else if (wantsPinChange) {
      const cleanNewPin = input.newPin!.trim();
      if (!/^\d{4}$/.test(cleanNewPin)) {
        return { error: 'El nuevo código debe ser exactamente de 4 números.' };
      }
      updates.pin_hash = hashPin(cleanNewPin);
    }
  }

  const { error: updateError } = await supabaseAdmin
    .from('members')
    .update(updates)
    .eq('id', currentMember.id);

  if (updateError) {
    return { error: 'No se pudieron guardar los cambios.' };
  }

  revalidatePath('/', 'layout');
  revalidatePath('/');
  revalidatePath('/turnos');
  revalidatePath('/mis-salmos');

  return { success: true };
}

export async function publishReflectionAction(
  assignmentId: string,
  content: string,
  prayerRequest?: string
) {
  const currentMember = await getCurrentMember();
  if (!currentMember) {
    return { error: 'Debes identificar quién eres antes de publicar.' };
  }

  if (!content.trim()) {
    return { error: 'Escribe tu reflexión antes de publicar.' };
  }

  // Verificar que el salmo realmente le pertenece al usuario logueado
  const { data: assignment } = await supabaseAdmin
    .from('assignments')
    .select('id, member_id')
    .eq('id', assignmentId)
    .single();

  if (!assignment || assignment.member_id !== currentMember.id) {
    return { error: 'No tienes permiso para publicar en el turno de otro compañero.' };
  }

  const { error } = await supabaseAdmin.from('reflections').upsert(
    {
      assignment_id: assignmentId,
      member_id: currentMember.id,
      content: content.trim(),
      prayer_request: prayerRequest?.trim() || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'assignment_id' }
  );

  if (error) {
    return { error: 'No se pudo guardar la reflexión.' };
  }

  await supabaseAdmin
    .from('assignments')
    .update({ status: 'completed' })
    .eq('id', assignmentId);

  revalidatePath('/');
  revalidatePath('/turnos');
  revalidatePath('/mis-salmos');
  return { success: true };
}

export async function toggleReactionAction(reflectionId: string, emoji: string) {
  const currentMember = await getCurrentMember();
  if (!currentMember) return { error: 'Identifícate primero.' };

  const { data: existing } = await supabaseAdmin
    .from('reactions')
    .select('id')
    .eq('reflection_id', reflectionId)
    .eq('member_id', currentMember.id)
    .eq('emoji', emoji)
    .maybeSingle();

  if (existing) {
    await supabaseAdmin.from('reactions').delete().eq('id', existing.id);
  } else {
    await supabaseAdmin.from('reactions').insert({
      reflection_id: reflectionId,
      member_id: currentMember.id,
      emoji,
    });
  }

  revalidatePath('/');
  return { success: true };
}

export async function addCommentAction(reflectionId: string, content: string) {
  const currentMember = await getCurrentMember();
  if (!currentMember) return { error: 'Identifícate primero.' };
  if (!content.trim()) return { error: 'Comentario vacío.' };

  await supabaseAdmin.from('comments').insert({
    reflection_id: reflectionId,
    member_id: currentMember.id,
    content: content.trim(),
  });

  revalidatePath('/');
  return { success: true };
}