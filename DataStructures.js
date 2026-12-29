export class DataStructures{
 constructor(){this.queue=[];this.stack=[];this.head=null;this.tail=null;this.records=[];}
 enqueue(car){this.queue.push(car);}
 dequeue(){return this.queue.shift()||null;}
 push(action){this.stack.push(action);}
 pop(){return this.stack.pop()||null;}
 append(record){const node={value:record,next:null};if(!this.head)this.head=node;else this.tail.next=node;this.tail=node;this.records.push(record);}
 getLinkedList(){const out=[];let n=this.head;while(n){out.push(n.value);n=n.next;}return out;}
}
