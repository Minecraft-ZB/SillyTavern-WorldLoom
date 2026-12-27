// HM01–HM02: a message the user hid (ST sets is_system) stays part of the story; real system messages do not.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StHost, storyMessages, confirmGreetingChange, isGenuineSystem } from '../../src/hosts/sillytavern/st';

describe('hidden messages', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([false,true])('skips only a real opening greeting after system rows (swipes=%s)', swipes => {
    const chat = [
      {is_system:true,mes:'system without provider metadata'},
      {is_system:true,mes:'note',extra:{type:'comment'}},
      {is_system:true,name:'Mira',mes:'A hidden opening',...(swipes ? {swipes:['A hidden opening']} : {})},
      {is_user:true,is_system:true,mes:'The hidden player input'},
      {name:'Mira',mes:'Another reply'},
    ];
    const c = {name2:'Mira', chat, chatMetadata:{}, extensionSettings:{canonEngine:{ignoreFirstMessage:true}}};
    vi.stubGlobal('SillyTavern',{getContext:()=>c});
    const host = new StHost({} as never);
    const before = structuredClone(chat);
    const roles = ['system','system','system','user','gm'];
    expect(host.peekTranscript().map(e=>e.role)).toEqual(roles);
    expect(storyMessages()).toEqual(chat.slice(3));
    expect(chat).toEqual(before);
    expect(host.readTranscript().map(e=>e.role)).toEqual(roles);
    expect(host.peekTranscript().map(e=>e.role)).toEqual(roles);
    c.extensionSettings.canonEngine.ignoreFirstMessage = false;
    expect(host.readTranscript().map(e=>e.role)).toEqual(['system','system','gm','user','gm']);
    const ask = vi.fn(()=>false);
    vi.stubGlobal('confirm',ask);
    expect(confirmGreetingChange(true)).toBe(false);
    expect(ask).toHaveBeenCalledWith(expect.stringContaining('从 3 条变为 2 条'));
  });

  it('never skips the player or a subsequent reply when the player spoke first', () => {
    const c = {chat:[{is_system:true,mes:'note'},{is_user:true,mes:'First!'},{mes:'Reply'}],
      chatMetadata:{},extensionSettings:{canonEngine:{ignoreFirstMessage:true}}};
    vi.stubGlobal('SillyTavern',{getContext:()=>c});
    const host = new StHost({} as never);
    expect(storyMessages()).toHaveLength(2);
    expect(host.peekTranscript().map(e=>e.role)).toEqual(['system','user','gm']);
    expect(host.readTranscript().map(e=>e.role)).toEqual(['system','user','gm']);
  });
  it('HM01 hidden player and GM messages are not system messages', () => {
    expect(isGenuineSystem({ is_user: true, is_system: true, mes: 'I walk.' })).toBe(false);
    expect(isGenuineSystem({ is_user: false, is_system: true, mes: 'The harbor.', extra: { canonEngine: { mid: 'msg_1', vid: 'var_1' } } })).toBe(false);
    // a legacy GM reply without a Canon id: it has the generating API / swipes
    expect(isGenuineSystem({ is_user: false, is_system: true, mes: 'The harbor.', swipes: ['The harbor.'], extra: { api: 'openai', model: 'x' } })).toBe(false);
    expect(isGenuineSystem({ is_user: false, is_system: false, mes: 'x' })).toBe(false);
  });

  it('HM02 real system messages stay system messages', () => {
    expect(isGenuineSystem({ is_user: false, is_system: true, name: 'SillyTavern System', mes: 'help' })).toBe(true);
    expect(isGenuineSystem({ is_user: false, is_system: true, name: 'Note', mes: 'a comment', extra: { type: 'comment' } })).toBe(true);
    expect(isGenuineSystem({ is_user: false, is_system: true, mes: 'narration', extra: { type: 'narrator' } })).toBe(true);
    expect(isGenuineSystem({ is_user: false, is_system: true, mes: 'tool', extra: { isSmallSys: true, tool_invocations: [] } })).toBe(true);
    expect(isGenuineSystem({ is_user: false, is_system: true, mes: 'bare' })).toBe(true);
  });
});
