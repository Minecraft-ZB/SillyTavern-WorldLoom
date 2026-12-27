import { describe, expect, it, vi } from 'vitest';
import {
  extractProtocolCalls, toolCallReply, unpackDraftReply, sseToCompletion,
} from '../../src/hosts/sillytavern/protocol-unpack';

const body = { story_scene: '走吧。走吧。', status: '距码头还有两站', options: ['等车', '步行'], think: '测试备注' };
const call = (id?: string, args: unknown = JSON.stringify(body), name = 'tell') =>
  ({ id, type: 'function', function: { name, arguments: args } });
const chat = (...calls: unknown[]) => ({choices:[{message:{tool_calls:calls}}]});
const sse = (...chunks: unknown[]) => sseToCompletion(chunks.map(c=>'data: '+JSON.stringify(c)+'\n\n').join('')+'data: [DONE]\n\n');
const delta = (...calls: unknown[]) => ({choices:[{delta:{tool_calls:calls}}]});
const expected = '<story_scene>\n走吧。走吧。\n</story_scene>\n\n<status>\n距码头还有两站\n</status>\n\n<options>\n等车\n步行\n</options>';
const twice = [expected,expected].join('\n\n');

describe('a single GM reply, duplicate tool result',()=>{
  it('does not alter the raw provider trace, reasoning order or intentionally repeated dialogue',()=>{
    const x=chat(call('a'),call('a'),call('a'));
    const before=JSON.stringify(x);
    expect(toolCallReply(x)).toEqual({text:expected,reasoning:'测试备注'});
    expect(unpackDraftReply(x,'')).toMatchObject({text:expected,fromTool:true});
    expect(extractProtocolCalls(x)).toHaveLength(3);
    expect(JSON.stringify(x)).toBe(before);
    expect(toolCallReply(chat(call('a')))?.text).toBe(expected);
  });
  it.each([
    ['responses',{output:[1,2].map(()=>({type:'function_call',call_id:'a',name:'tell',arguments:JSON.stringify(body)}))}],
    ['gemini',{parts:[1,2].map(()=>({functionCall:{id:'a',name:'tell',args:{...body}}}))}],
    ['claude',{content:[1,2].map(()=>({type:'tool_use',id:'a',name:'tell',input:{...body}}))}],
    ['openai folded frames',sse(delta({...call('a'),index:0}),delta({...call('a'),index:1}))],
    ['openai repeated full frames',sse(delta({...call('a'),index:0}),delta({...call('a'),index:0}))],
  ])('handles %s without cutting similar paragraphs',(_name,data)=>{
    expect(toolCallReply(data)?.text).toEqual(expected);
  });
  it('distinct calls, non-adjacent repeats and independent replies do not share a filter',()=>{
    expect(toolCallReply(chat(call('a'),call('b'),call('a')))?.text).toBe(twice);
    expect(toolCallReply(chat(call('a')))?.text).toBe(expected);
  });
  it('preserves id-less repeated calls and different payloads under the same id',()=>{
    expect(toolCallReply(chat(call(),call()))?.text).toBe(twice);
    expect(toolCallReply(chat(call('a'),call('a',body,'other')))?.text).toBe(twice);
    const x=chat(call('a'),call('a',{...body,status:'到站'}));
    expect(toolCallReply(x)?.text).toBe([expected,expected.replace(body.status,'到站')].join('\n\n'));
  });
  it('never deduplicates truncated JSON from recovered partial text',()=>{
    const c=call('a','{"story_scene":"还有半句');
    expect(toolCallReply(chat(c,c))?.text.split('还有半句')).toHaveLength(3);
  });
  it('honors text first, even if it repeats a paragraph or contains controls',()=>{
    const d=chat(call('a'),call('a'));
    expect(unpackDraftReply(d,twice)).toMatchObject({fromTool:false,text:twice});
    expect(unpackDraftReply({choices:[{message:{content:twice,tool_calls:[call('a'),call('a')]}}]},'').text).toBe(twice);
  });
  it('assembles repeated identical *fragments* before checking complete calls',()=>{
    const frame = (s:string)=>delta({index:0,function:{arguments:s}});
    const d=sse(delta({...call('a','{"reply":"'),index:0}),frame('等我'),frame('等我'),frame('"}'));
    expect(toolCallReply(d)?.text).toBe('等我等我');
  });
});

describe('evidence for a tool-only reply', () => {
  it('only emits counters, only on the fallback path, even with multiple conflicting calls', () => {
    const report = vi.fn();
    const payload = chat(call('secret'), call('secret'), call('secret', JSON.stringify(body, null, 2)),
      call(), call('bad','{"reply":"余句'));
    unpackDraftReply(payload, twice, undefined, report);
    expect(report).not.toHaveBeenCalled();
    const text = unpackDraftReply(payload, '', undefined, report).text;
    expect(text).toBe([expected, expected, expected, '<reply>\n余句\n</reply>'].join('\n\n'));
    expect(report.mock.calls).toEqual([[{duplicates:1, conflicts:1, unidentified:1, incomplete:1}]]);
    expect(toolCallReply(chat(call('a'),call('a')), () => {throw Error('unavailable');})?.text).toBe(expected);
  });
  it('never compares generated Gemini identifiers as provider IDs, including a collision', () => {
    const report = vi.fn();
    const data = sse({candidates:[{content:{parts:[
      {functionCall:{name:'tell',args:body}}, {functionCall:{id:'gemini_call_0',name:'tell',args:body}},
    ]}}]});
    expect(toolCallReply(data, report)?.text).toBe(twice);
    expect(report).toHaveBeenCalledWith({duplicates:0, conflicts:0, unidentified:1, incomplete:0});
  });
  it('keeps conflicting completed Responses slots as separate evidence', () => {
    const report = vi.fn();
    const data = sse({type:'response.completed',response:{output:[body, {...body,status:'下车'}].map(args=>({
      type:'function_call',name:'tell',call_id:'a',arguments:JSON.stringify(args),
    }))}});
    expect(toolCallReply(data, report)?.text).toBe(expected+'\n\n'+expected.replace(body.status,'下车'));
    expect(report).toHaveBeenCalledWith({duplicates:0,conflicts:1,unidentified:0,incomplete:0});
  });
});
