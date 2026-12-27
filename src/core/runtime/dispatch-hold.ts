export class DispatchHold {
  private held=false;
  private wake=new Set<()=>void>();
  get paused(){return this.held;}
  pause(){this.held=true;}
  resume(){
    this.held=false;
    for(const done of [...this.wake])done();
  }
  async wait(signal:AbortSignal){
    while(this.held){
      signal.throwIfAborted();
      await new Promise<void>(resolve=>{
        const done=()=>{this.wake.delete(done);signal.removeEventListener('abort',done);resolve();};
        this.wake.add(done);
        signal.addEventListener('abort',done,{once:true});
      });
    }
    signal.throwIfAborted();
  }
}
