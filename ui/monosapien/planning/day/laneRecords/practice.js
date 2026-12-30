// Original short readings, deliberately separate from the daily journal.
const thoughts = [
  ['The water takes a moment to settle after a ripple. Give yourself that moment, too.', 'What can wait for a little while?'],
  ['A small kindness often reaches further than the person who offered it can see.', 'Whose kindness stayed with you?'],
  ['You can change your mind after listening. Leave a little room for that today.', 'Who might see this differently?'],
  ['Think of an ordinary moment you would have missed if you had been in a hurry.', 'What did you notice?'],
  ['Some work is quiet. A boundary kept or a promise remembered counts, too.', 'What did you quietly make room for?'],
  ['There is time for one honest sentence before you decide what comes next.', 'What have you wanted to say out loud?'],
  ['Remember a place where you felt completely at ease. Stay there for a breath.', 'What made that place feel safe?'],
  ['A familiar voice can bring a whole season of your life back into focus.', 'Who would you like to hear from?'],
  ['There may be a simpler way to carry this. You can ask someone to share it.', 'Where would a little help matter most?'],
  ['Notice the light on the water. Even an ordinary morning has something you only get to see once.', 'What would you like to remember about today?'],
  ['You can give a question your full attention and still leave it open.', 'What feels unfinished right now?'],
  ['Sometimes the most generous thing you can give someone is a few unhurried minutes.', 'Who deserves your undivided attention today?'],
  ['Take a moment with something that went well before moving on to the next decision.', 'What made that possible?'],
  ['A promise to yourself deserves a place in your day.', 'What small promise would you like to keep?']
]

// The verse and the original prayer have separate labels in the reading.
const scripture = [
  ['Psalm 56:3', 'What time I am afraid, I will trust in thee.', 'Lord, meet me in the part of today that feels uncertain. Help me take one faithful step. Amen.'],
  ['1 Corinthians 16:14', 'Let all your things be done with charity.', 'Lord, let love shape my words, especially in the conversation I find difficult. Amen.'],
  ['Psalm 119:105', 'Thy word is a lamp unto my feet, and a light unto my path.', 'God, give me enough light for my next step and patience for the rest. Amen.'],
  ['1 Thessalonians 5:17', 'Pray without ceasing.', 'God, help me remember you between meetings, on the way home and in the stillness tonight. Amen.'],
  ['John 11:35', 'Jesus wept.', 'Jesus, give me the courage to sit beside someone in sorrow and simply be there. Amen.'],
  ['Proverbs 16:3', 'Commit thy works unto the LORD, and thy thoughts shall be established.', 'Lord, I bring you the work ahead. Keep my intentions clear and my choices honest. Amen.'],
  ['Psalm 121:2', 'My help cometh from the LORD, which made heaven and earth.', 'Lord, help me recognise the care I receive today and offer that care to someone else. Amen.'],
  ['1 Thessalonians 5:16', 'Rejoice evermore.', 'God, open my eyes to a small joy I might otherwise hurry past. Thank you for it. Amen.']
]

function element(parent, tag, text='', cls='') {
  const node=document.createElement(tag)
  if (cls) node.className=cls
  node.textContent=text
  parent.append(node)
  return node
}
function button(parent, title, action, cls='') {
  const node=element(parent,'button',title,cls)
  node.type='button'
  node.onclick=action
  return node
}

export function practices({today,scope,reflect,meditate,openPage,notify}) {
  const key=typeof scope==='string' && scope ? 'memory-lane.practice.v1.'+scope : null
  function preference() {
    try {
      const value=key && JSON.parse(localStorage.getItem(key))
      if(value?.mode==='scripture')return {mode:'scripture'}
      if(value?.mode==='personal' && typeof value.text==='string' && value.text.trim() && value.text.length<=6000) {
        return {mode:'personal',name:typeof value.name==='string'?value.name.slice(0,70):'',text:value.text}
      }
    } catch {
      // The default works even in browsers that block local preferences.
    }
    return {mode:'quiet'}
  }
  function daily(day) {
    const choice=preference()
    // Use the host's calendar day. Daylight saving and travel should not
    // advance a reading twice within the same journal date.
    const n=Math.floor(Date.parse(day+'T00:00:00Z')/86400000) || 0
    const pick=items=>items[((n%items.length)+items.length)%items.length]
    if(choice.mode==='scripture') {
      const [source,text,prayer]=pick(scripture)
      return {title:'Scripture & prayer',source:source+' · KJV',text,prayer,
        question:'What would you like to bring to prayer today?'}
    }
    if(choice.mode==='personal') {
      return {title:choice.name||'My reading',text:choice.text,
        question:'Which words do you want to carry with you today?'}
    }
    const [text,question]=pick(thoughts)
    return {title:'A quiet moment',text,question}
  }
  function prompt() {
    const {text,source,prayer}=daily(today())
    return [text,source,prayer].filter(Boolean).join('\n\n')
  }
  function reading() {
    const day=today(), item=daily(day)
    const date=new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',timeZone:'UTC'})
    const page=openPage('Faith · '+date,item.title)
    if(item.source)element(page,'small',item.source)
    const quote=element(page,'blockquote',item.text)
    quote.style.whiteSpace='pre-wrap'
    quote.style.overflowWrap='anywhere'
    if(item.prayer) {
      element(page,'small','A short prayer')
      element(page,'p',item.prayer)
    }
    const card=element(page,'div','','tile')
    element(card,'p',item.question)
    const actions=element(card,'div','','row')
    actions.style.flexWrap='wrap'
    const draft=[item.source,item.question].filter(Boolean).join('\n')+'\n\n'
    button(actions,item.prayer?'Reflect in prayer':'Reflect on this',()=>reflect(draft),'primary')
    button(actions,'Sit for 3 minutes',()=>meditate(3))
    element(card,'p','You can edit the prompt in your daily journal before saving.','fine')
    button(page,'Choose my reading',settings)
  }
  function settings() {
    const saved=preference()
    const page=openPage('Faith','Choose my reading')
    const form=element(page,'form','','stack')
    const label=element(form,'label','Daily practice')
    const mode=element(label,'select')
    for(const [value,title] of [
      ['quiet','A quiet thought'],['scripture','Christian scripture & prayer'],['personal','My own reading or prayer']
    ])element(mode,'option',title).value=value
    mode.value=saved.mode
    const intro=element(form,'p','','fine')
    const custom=element(form,'div','','stack')
    const name=element(element(custom,'label','Name or tradition (optional)'),'input')
    name.maxLength=70
    name.placeholder='My morning reading'
    name.value=saved.name||''
    const text=element(element(custom,'label','My usual reading or prayer'),'textarea')
    text.rows=6
    text.maxLength=6000
    text.value=saved.text||''
    text.placeholder='Write or paste the words you return to.'
    function show() {
      custom.hidden=mode.value!=='personal'
      text.required=!custom.hidden
      intro.textContent=({
        quiet:'An original thought and a question each day, without a religious theme.',
        scripture:'A verse from the King James Bible and an original short prayer each day.',
        personal:'Return to the same words each day. Any tradition is welcome.'
      })[mode.value]
      if(saved.mode==='personal'&&custom.hidden)intro.textContent+=' Saving this choice removes your previous custom text.'
    }
    mode.onchange=show
    show()
    element(form,'p','Saved only in this browser. Anyone using this browser profile may see your choice and custom words. Your journal is separate.','fine')
    const actions=element(form,'div','','row')
    actions.style.flexWrap='wrap'
    const submit=element(actions,'button','Save choice','primary')
    submit.type='submit'
    button(actions,'Cancel',reading)
    const status=element(form,'p','','fine')
    status.setAttribute('role','alert')
    function save(value) {
      try {
        if(!key)throw Error()
        if(value)localStorage.setItem(key,JSON.stringify(value))
        else localStorage.removeItem(key)
      }catch{
        status.textContent='Browser storage is unavailable. Your choice could not be saved.'
        return
      }
      reading()
      notify(value?'Reading preference saved on this browser.':'Reading preference removed from this browser.')
    }
    form.onsubmit=event=>{
      event.preventDefault()
      if(mode.value==='personal'&&!text.value.trim()){
        status.textContent='Add your reading or prayer.'
        text.focus()
        return
      }
      save(mode.value==='personal'?{mode:'personal',name:name.value.trim(),text:text.value.trim()}:{mode:mode.value})
    }
    if(saved.mode!=='quiet'){
      const clear=button(form,'Forget my choice',()=>{
        clear.hidden=true
        const confirm=element(form,'div','','tile')
        element(confirm,'p','Remove your saved choice and any custom reading from this browser? Your journal will stay as it is.')
        button(confirm,'Remove choice',()=>save(null))
        button(confirm,'Keep it',()=>{confirm.remove();clear.hidden=false;clear.focus()}).focus()
      })
    }
  }
  return {reading,settings,prompt,daily}
}
