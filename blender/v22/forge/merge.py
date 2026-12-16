"""Preserve original data exactly; concatenate the two embedded buffers."""
def unpack(path):
    payload=path.read_bytes()
    assert struct.unpack_from('<4sII',payload)==(b'glTF',2,len(payload))
    stop=20+struct.unpack_from('<I',payload,12)[0]
    doc=json.loads(payload[20:stop])
    size,fourcc=struct.unpack_from('<I4s',payload,stop)
    binary=payload[stop+8:]
    assert fourcc==b'BIN\0' and size==len(binary) and size%4==0
    assert len(doc['buffers'])==1 and doc['buffers'][0]['byteLength']<=size
    assert len(doc['scenes'])==1 and all(set(i)=={'mesh','name'} for i in doc['nodes'])
    return doc,binary

def combine():
    dst,old=unpack(src/'original.glb')
    add,buff=unpack(src/'seven.glb')
    assert len(dst['nodes'])==68 and len(add['nodes'])==28
    assert set(add['nodes'][i]['name'] for i in add['scenes'][0]['nodes'])=={f'{i}_{name}' for i in range(18,25) for name in ['spine','mask','chest','head']}
    matids={m['name']:i for i,m in enumerate(dst['materials'])}
    for mat in add['materials']:
        if mat['name'] not in matids:
            assert mat['name'] in ('0','8'),mat['name']
            matids[mat['name']]=len(dst['materials'])
            dst['materials'].append(mat)
    for node in add['nodes']:node['mesh']+=len(dst['meshes'])
    for mesh in add['meshes']:
        for p in mesh['primitives']:
            p['material']=matids[add['materials'][p['material']]['name']]
            p['indices']+=len(dst['accessors'])
            p['attributes']={k:i+len(dst['accessors']) for k,i in p['attributes'].items()}
    for a in add['accessors']:a['bufferView']+=len(dst['bufferViews'])
    for v in add['bufferViews']:v['byteOffset']=len(old)+v.get('byteOffset',0)
    dst['scenes'][0]['nodes'].extend(i+len(dst['nodes']) for i in add['scenes'][0]['nodes'])
    for name in ['nodes','meshes','accessors','bufferViews']:dst[name].extend(add[name])
    data=old+buff
    dst['extensionsUsed']=list(dict.fromkeys(dst.get('extensionsUsed',[])+add.get('extensionsUsed',[])))
    dst['buffers'][0]['byteLength']=len(data)
    meta=json.dumps(dst,separators=(',',':')).encode('utf-8')
    meta+=b' '*(-len(meta)%4)
    output=struct.pack('<4sIII4s',b'glTF',2,len(data)+len(meta)+28,len(meta),b'JSON')+meta+struct.pack('<I4s',len(data),b'BIN\0')+data
    dstfile=src/'wardrobe.glb'
    dstfile.write_bytes(output)
    reread,combined=unpack(dstfile)
    assert combined[:len(old)]==old and len(reread['nodes'])==96
    print('Wardrobe',len(output),'bytes',hashlib.sha256(output).hexdigest())
combine()

