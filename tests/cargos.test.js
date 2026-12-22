const test=require('node:test')
const assert=require('node:assert/strict')
const {leadershipRole:can}=require('../lib/db')
test('cargos de liderança com símbolos e acentos',()=>{
  for(const name of ['A.D.M.','✦ i.G.L.','g L','CAPITÃ','Capitão','capital','♛ dOna','★ M.a.NaGer']){
    assert(can({hierarchy:name}))
    assert(can({hierarchy:'Player',roleIds:['r']},[{id:'r',name}]))
  }
})
test('não aceita apelido, cargo parcial, pendência ou tryout',()=>{
  for(const name of ['ex-IGL','IGL2','Player','Coach','Sub Manager','']){
    assert(!can({name:'Manager',hierarchy:name}))
  }
  assert(!can({hierarchy:'Dona',accountStatus:'pending'}))
  assert(!can({hierarchy:'Tryout',roleIds:['r']},[{id:'r',name:'IGL'}]))
})
test('auditoria é separada da gestão de cargos',()=>{
  for(const name of ['I.G.L.','GL','Capital']){
    assert(can({hierarchy:name}))
    assert(!can({hierarchy:name},[],true))
  }
  for(const name of ['Capitão','✦ Capitã','Dona','Manager','A.D.M.']){
    assert(can({hierarchy:'IGL',roleIds:['a']},[{id:'a',name}],true))
    assert(!can({hierarchy:'Tryout',roleIds:['a']},[{id:'a',name}],true))
  }
})
