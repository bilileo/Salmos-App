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